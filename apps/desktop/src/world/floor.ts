import type { QueuedIssue, Snapshot, Try } from "@mira/contract/api";
import type { Log } from "@mira/contract/factory-log";
import { newestBlueprint, withStagesOf } from "@mira/core/blueprint";
import { triesAt } from "@mira/core/moment";
import { keyOf, type Task, tasksOf } from "@mira/core/tasks";
import { isGoing } from "../home-list.tsx";
import { costOn, dailyLimits, RESULTS, startedOn, waitsSince } from "../task-view.ts";
import { type Layout, layOut, QUEUE, TRAY } from "./layout.ts";

// One per issue: a new try is the same crate.
export type Crate = {
	key: string;
	issue: string;
	title: string | null;
	// `QUEUE`, `TRAY`, or the name of a station.
	place: string;
	// Its number among those at the same place.
	slot: number;
	// The stages its latest try went through.
	trail: string[];
	// The factory goes on with it by itself, now or once a pause ends.
	isGoing: boolean;
	// An agent or CI works on it right now.
	isAtWork: boolean;
	// How it stands, in a word or two.
	says: string;
};

export type Machine = {
	project: string;
	layout: Layout;
	crates: Crate[];
	// Those merged, which leave under a drone.
	merged: ReadonlySet<string>;
	// Its project reached a day's limit, so no new work comes.
	isAtLimit: boolean;
};

// How crates get to their places: as it happens, faster in a replay that plays, or at once when you go to a moment.
export type Pace = "live" | "playing" | "sought";

export type Floor = {
	machines: Machine[];
	isOn: boolean;
	// Every task as it was then, by its key.
	tasks: ReadonlyMap<string, Task>;
};

type Facts = {
	// Of all projects, also the hidden ones: a day's limit counts them.
	snapshot: Snapshot;
	hidden: string[];
	// The keys of what is snoozed.
	asleep: ReadonlySet<string>;
	// Or the moment of a replay.
	now: number;
	// The last day's logs, only in a replay.
	past?: Log[] | undefined;
};

// What stands where in World. Every project the factory worked on has a machine, oldest first, unless it is hidden.
// O(projects × tries), a few of the first and some hundreds of the second, on every tick of the clock.
export function floorAt({ snapshot, hidden, asleep, now, past }: Facts): Floor {
	const { projects } = snapshot;
	const tries = past === undefined ? snapshot.tries : triesAt(past, snapshot.tries, now);
	// GitHub only says what is labelled now.
	const queue = past === undefined ? snapshot.queue : [];
	const replayed = new Set(past?.map(({ id }) => id));
	const spent = costOn(tries, now);
	const started = startedOn(tries, now);

	const machines = projects
		.filter((name) => !hidden.includes(name))
		.flatMap((project) => {
			const ofProject = (aTry: Try) => aTry.project === project;
			// A replay keeps the machines of now, so none comes, goes or changes shape while you watch.
			const known = snapshot.tries.filter(ofProject);
			const blueprint = newestBlueprint(known);

			// The factory never worked on it.
			if (blueprint === undefined) {
				return [];
			}

			const latest = tasksOf(tries.filter(ofProject)).map((task) => task.latest);
			const going = latest.filter((aTry) => isGoing({ latest: aTry }));
			const waiting = latest
				.filter((aTry) => aTry.needsYou && !asleep.has(keyOf(aTry)))
				.sort((a, b) => waitsSince(a) - waitsSince(b));
			// Any of these can be on screen at some moment of the replay.
			const watched = known.filter((aTry) => replayed.has(aTry.id));
			const limits = dailyLimits(tries, project);

			return [
				{
					project,
					layout: layOut(withStagesOf(blueprint, [...watched, ...going, ...waiting])),
					crates: numbered([
						...queue.filter((issue) => issue.project === project).map(upNext),
						...going.map(atStation),
						...waiting.map(inTray),
					]),
					merged: new Set(latest.filter(({ state }) => state === "merged").map(keyOf)),
					isAtLimit: limits !== undefined && (spent >= limits.usd || started >= limits.tries),
				},
			];
		});

	return {
		machines,
		// Mira doesn't know when the factory was off.
		isOn: snapshot.factoryOn || past !== undefined,
		tasks: new Map(tasksOf(tries).map((task) => [task.key, task])),
	};
}

type Placed = Omit<Crate, "slot">;

const upNext = (issue: QueuedIssue): Placed => ({
	key: keyOf(issue),
	issue: issue.issue,
	title: issue.title,
	place: QUEUE,
	trail: [],
	isGoing: false,
	isAtWork: false,
	says: "Up next",
});

function atStation(aTry: Try): Placed {
	return {
		key: keyOf(aTry),
		issue: aTry.issue,
		title: aTry.title,
		// It just started, so no stage has it yet.
		place: aTry.steps.at(-1)?.stage ?? QUEUE,
		trail: trailOf(aTry),
		isGoing: true,
		isAtWork: aTry.state !== "paused",
		says: aTry.state === "working" ? "Running" : RESULTS[aTry.state].label,
	};
}

const inTray = (aTry: Try): Placed => ({
	key: keyOf(aTry),
	issue: aTry.issue,
	title: aTry.title,
	place: TRAY,
	trail: trailOf(aTry),
	isGoing: false,
	isAtWork: false,
	says: RESULTS[aTry.state].label,
});

const trailOf = ({ steps }: Try) => steps.map(({ stage }) => stage);

function numbered(crates: Placed[]): Crate[] {
	const counts = new Map<string, number>();

	return crates.map((crate) => {
		const slot = counts.get(crate.place) ?? 0;

		counts.set(crate.place, slot + 1);

		return { ...crate, slot };
	});
}

export const cratesAt = ({ crates }: Machine, place: string) =>
	crates.filter((crate) => crate.place === place);

// Such as "2 running, 3 waiting for you".
export function countsOf(machines: Machine[]): string {
	const crates = machines.flatMap((machine) => machine.crates);
	const running = crates.filter(({ isGoing: isRunning }) => isRunning).length;
	const waiting = crates.filter(({ place }) => place === TRAY).length;

	if (running === 0 && waiting === 0) {
		return "Nothing is running";
	}

	return [
		running === 0 ? "" : `${running} running`,
		waiting === 0 ? "" : `${waiting} waiting for you`,
	]
		.filter(Boolean)
		.join(", ");
}

// `machines` are the ones you look at.
export function titleOf(machines: Machine[], isOn: boolean): string {
	if (machines.length === 0) {
		return "No task yet";
	}

	if (!isOn) {
		return "Factory off";
	}

	return machines.every(({ isAtLimit }) => isAtLimit)
		? "Today's limit is reached"
		: countsOf(machines);
}
