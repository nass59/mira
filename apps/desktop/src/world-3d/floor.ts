import type { QueuedIssue, Snapshot, Try } from "@mira/contract/api";
import { newestBlueprint, withStagesOf } from "@mira/core/blueprint";
import { keyOf, tasksOf } from "@mira/core/tasks";
import { isGoing } from "../home-list.tsx";
import { costOn, dailyLimits, RESULTS, startedOn, waitsSince } from "../task-view.ts";
import { type Layout, layOut, QUEUE, TRAY } from "./layout.ts";

// One per issue: a new try is the same crate.
export type Crate = {
	key: string;
	issue: string;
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

export type Floor = { machines: Machine[]; isOn: boolean };

type Facts = {
	// Of all projects, also the hidden ones: a day's limit counts them.
	snapshot: Snapshot;
	hidden: string[];
	// The keys of what is snoozed.
	asleep: ReadonlySet<string>;
	now: number;
};

// What stands where in World. Every project the factory worked on has a machine, oldest first, unless it is hidden.
// O(projects × tries), a few of the first and some hundreds of the second, on every tick of the clock.
export function floorAt({ snapshot, hidden, asleep, now }: Facts): Floor {
	const { tries, queue, projects, factoryOn } = snapshot;
	const spent = costOn(tries, now);
	const started = startedOn(tries, now);

	const machines = projects
		.filter((name) => !hidden.includes(name))
		.flatMap((project) => {
			const mine = tries.filter((aTry) => aTry.project === project);
			const blueprint = newestBlueprint(mine);

			// The factory never worked on it.
			if (blueprint === undefined) {
				return [];
			}

			const tasks = tasksOf(mine).map(({ latest }) => latest);
			const going = tasks.filter((aTry) => isGoing({ latest: aTry }));
			const waiting = tasks
				.filter((aTry) => aTry.needsYou && !asleep.has(keyOf(aTry)))
				.sort((a, b) => waitsSince(a) - waitsSince(b));
			const limits = dailyLimits(tries, project);

			return [
				{
					project,
					layout: layOut(withStagesOf(blueprint, [...going, ...waiting])),
					crates: numbered([
						...queue.filter((issue) => issue.project === project).map(upNext),
						...going.map(atStation),
						...waiting.map(inTray),
					]),
					merged: new Set(tasks.filter(({ state }) => state === "merged").map(keyOf)),
					isAtLimit: limits !== undefined && (spent >= limits.usd || started >= limits.tries),
				},
			];
		});

	return { machines, isOn: factoryOn };
}

type Placed = Omit<Crate, "slot">;

const upNext = (issue: QueuedIssue): Placed => ({
	key: keyOf(issue),
	issue: issue.issue,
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
