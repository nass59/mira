import type { QueuedIssue, Step, Task, TaskDetail } from "@mira/contract/api";
import type { Log } from "@mira/contract/factory-log";
import { detailFrom } from "@mira/core/detail";
import { DAY_MS } from "@mira/core/moment";
import { duration } from "../format.ts";
import { titleOf } from "../task-button.tsx";
import { describe, isRunning, liveOf, RESULTS, stageName } from "../task-view.ts";
import {
	CRATE,
	type PlaceName,
	type Room,
	type RoomName,
	type Rooms,
	type Spot,
	spotAt,
	spotIn,
} from "./map.ts";

// "idle" without a task, "quiet" when its agent has done nothing for a while, "stuck" when it can't go on.
export type Mood = "idle" | "work" | "quiet" | "stuck";

export type Crate = {
	// One per issue: a new try is the same crate.
	key: string;
	project: string;
	issue: string;
	// Null for an issue that waits on GitHub, without a task yet.
	task: string | null;
	place: PlaceName;
	spot: Spot;
	label: string;
	isOpen: boolean;
	pieces: number;
	// The result of its latest checks.
	seal: "ok" | "bad" | null;
	// On its way back from review.
	isBack: boolean;
};

export type Worker = { room: RoomName; bench: number; mood: Mood; skills: string[]; says: string };

export type Boards = Record<"triage" | "implement" | "review", string[]>;

export type Scene = {
	rooms: Rooms;
	crates: Crate[];
	// One per bench, busy or not.
	workers: Worker[];
	boards: Boards;
	// Spent in the 24 hours before.
	costs: Record<RoomName, number>;
};

export const PIECES = 6;

const WRITES: ReadonlySet<string> = new Set(["Write", "Edit"]);

const keyOf = ({ project, issue }: QueuedIssue | Task) => `${project}#${issue}`;

export const isRecent = (at: string | null, moment: number) =>
	at !== null && Date.parse(at) <= moment && Date.parse(at) > moment - DAY_MS;

// What stands where on the island. `tasks`, `queue` and `logs` hold what was known at `moment`.
// O(n) in events of the last day, on every tick of the clock: about 700 on a busy one.
export function sceneAt(
	rooms: Rooms,
	tasks: Task[],
	queue: QueuedIssue[],
	logs: Log[],
	moment: number,
): Scene {
	const details = new Map(logs.map((log) => [log.id, detailFrom(log.events)]));
	const latest = [...new Map(tasks.map((task) => [keyOf(task), task])).values()];
	const atWork = [
		...latest.filter((task) => isRunning(task) || task.state === "interrupted"),
		// Last, so one that waits for CI never takes the bench of one that works.
		...latest.filter((task) => task.state === "ci"),
	];
	const crateOf = (task: Task, place: PlaceName, spot: Spot, where: string): Crate => ({
		key: keyOf(task),
		project: task.project,
		issue: task.issue,
		task: task.id,
		place,
		spot,
		label: `#${task.issue} ${titleOf(task)}: ${where}`,
		...contentOf(details.get(task.id), place),
		isBack: place === "implement" && task.steps.at(-2)?.stage === "review",
	});
	const seats = rooms.flatMap((room) =>
		atWork
			.filter((task) => roomOf(rooms, task.steps.at(-1)) === room.name)
			.map((task, index) => ({
				room,
				bench: room.benches[index],
				task,
				spot: spotAt(room, index),
			})),
	);
	const byEnd = (a: Task, b: Task) =>
		Date.parse(a.decidedAt ?? a.endedAt ?? "") - Date.parse(b.decidedAt ?? b.endedAt ?? "");
	const merged = latest.filter(
		(task) => task.state === "merged" && isRecent(task.decidedAt, moment),
	);

	return {
		rooms,
		crates: [
			...queue.map((issue, index) => waiting(issue, index)),
			...seats.map(({ room, task, spot }) => crateOf(task, room.name, spot, stageName(room.name))),
			...latest
				.filter((task) => task.needsYou)
				.sort(byEnd)
				.map((task, index) =>
					crateOf(task, "you", spotIn("you", index), RESULTS[task.state].label),
				),
			...merged
				.sort(byEnd)
				.map((task, index) => crateOf(task, "truck", spotIn("truck", index), "Merged")),
		].sort((a, b) => depth(a.spot) - depth(b.spot)),
		workers: rooms.flatMap((room) =>
			room.benches.map((bench) =>
				workerAt(room, bench, seats.find((seat) => seat.bench === bench)?.task, moment),
			),
		),
		boards: boardsOf(tasks, details, seats),
		costs: costsOf(rooms, tasks, moment),
	};
}

// What is nearer is drawn later.
const depth = ({ x, y, z }: Spot) => (x + CRATE / 2) * 0.47 + (y + CRATE / 2) * 0.88 + z * 0.2;

// ponytail: any other stage of a Blueprint works in Implement. Give it its own room once a project has one.
function roomOf(rooms: Rooms, step: Step | undefined): RoomName {
	const stage = step === undefined ? "triage" : step.stage;

	return rooms.find((room) => room.name === stage)?.name ?? "implement";
}

const waiting = (issue: QueuedIssue, index: number): Crate => ({
	key: keyOf(issue),
	project: issue.project,
	issue: issue.issue,
	task: null,
	place: "queue",
	spot: spotIn("queue", index),
	label: `#${issue.issue} ${issue.title}: Up next, on GitHub`,
	isOpen: false,
	pieces: 0,
	seal: null,
	isBack: false,
});

// A crate gets a piece for each file its agent writes or edits.
function contentOf(detail: TaskDetail | undefined, place: PlaceName) {
	const steps = detail?.steps ?? [];
	const isOpen = ["triage", "architect", "implement"].includes(place);
	const checks = steps.filter((step) => step.checks.length > 0).at(-1)?.checks;
	const writes = steps.flatMap((step) => step.actions).filter(({ tool }) => WRITES.has(tool));
	const result = checks?.every((check) => check.ok) ? ("ok" as const) : ("bad" as const);

	return {
		isOpen,
		pieces: Math.min(PIECES, writes.length),
		seal: isOpen || checks === undefined ? null : result,
	};
}

function workerAt(room: Room, bench: number, task: Task | undefined, moment: number): Worker {
	if (task === undefined) {
		return { room: room.name, bench, mood: "idle", skills: [], says: "" };
	}

	const step = task.steps.at(-1);
	const skills = [...new Set([...(step?.skills ?? []), ...(step?.givenSkills ?? [])])];

	return { room: room.name, bench, skills, ...moodOf(task, moment) };
}

// Fits over a robot; the rows under the island say the rest.
const BRIEF: Record<string, string> = {
	"In the browser": "Browsing",
	"Opening skill": "Learning",
	"Looking for a tool": "Searching",
	"Moving to the next step": "Moving on",
};

function moodOf(task: Task, moment: number): Pick<Worker, "mood" | "says"> {
	if (task.state === "ci") {
		return { mood: "work", says: "CI running" };
	}

	if (task.state !== "working") {
		return { mood: "stuck", says: RESULTS[task.state].label };
	}

	const { tone, label } = liveOf(task, moment);

	if (tone === "work") {
		return { mood: "work", says: (BRIEF[label] ?? label).slice(0, 12) };
	}

	const step = task.steps.at(-1);
	const last = step?.endedAt ?? step?.lastAction?.at ?? step?.startedAt ?? task.startedAt;

	return { mood: "quiet", says: `Silent ${duration(moment - Date.parse(last))}` };
}

// Where an agent did something last. Null when nothing runs.
export function busiestRoom(rooms: Rooms, tasks: Task[]): RoomName | null {
	const lastSign = ({ steps, startedAt }: Task) =>
		Date.parse(steps.at(-1)?.lastAction?.at ?? steps.at(-1)?.startedAt ?? startedAt);
	const [busiest] = tasks.filter(isRunning).sort((a, b) => lastSign(b) - lastSign(a));

	return busiest === undefined ? null : roomOf(rooms, busiest.steps.at(-1));
}

type Seat = { room: Room; task: Task };

// What triage and review said last, and what is being done in implement.
function boardsOf(tasks: Task[], details: ReadonlyMap<string, TaskDetail>, seats: Seat[]): Boards {
	const said = (stage: RoomName) =>
		tasks
			.flatMap(({ id, issue, steps }) =>
				steps.map(({ stage: of, endedAt }, index) => ({
					of,
					endedAt: Date.parse(endedAt ?? ""),
					text: `#${issue} ${plain(details.get(id)?.steps[index]?.report ?? "")}`,
					hasReport: Boolean(details.get(id)?.steps[index]?.report),
				})),
			)
			.filter(({ of, hasReport }) => of === stage && hasReport)
			.sort((a, b) => a.endedAt - b.endedAt)
			.at(-1)?.text ?? "";
	const actions = seats
		.filter(({ room }) => room.name === "implement")
		.flatMap(({ task }) =>
			(details.get(task.id)?.steps.at(-1)?.actions ?? []).map((action) => ({
				at: action.at,
				text: `#${task.issue} ${describe(action).label} ${withoutFolders(describe(action).detail)}`,
			})),
		)
		.sort((a, b) => a.at.localeCompare(b.at))
		.slice(-5);

	return {
		triage: wrap(said("triage"), 18, 7),
		implement: actions.map(({ text }) => text.slice(0, 27)),
		review: wrap(said("review"), 22, 6),
	};
}

// Reports are Markdown, and a board only has room for words.
const plain = (markdown: string) =>
	markdown
		.replace(/[*_`#>|]+/g, "")
		.replace(/\s+/g, " ")
		.trim();

const withoutFolders = (text: string) => text.replace(/\S*\/(?=\S)/g, "");

export function wrap(text: string, columns: number, rows: number): string[] {
	const lines: string[] = [];

	for (const word of text.split(" ").filter(Boolean)) {
		const joined = `${lines.at(-1) ?? ""} ${word}`.trim();

		if (lines.length > 0 && joined.length <= columns) {
			lines[lines.length - 1] = joined;
		} else if (lines.length < rows) {
			lines.push(word.slice(0, columns));
		} else {
			break;
		}
	}

	return lines;
}

function costsOf(rooms: Rooms, tasks: Task[], moment: number): Scene["costs"] {
	const costs = { triage: 0, architect: 0, implement: 0, review: 0, pr: 0 };

	for (const step of tasks.flatMap((task) => task.steps)) {
		if (isRecent(step.endedAt, moment)) {
			costs[roomOf(rooms, step)] += step.costUsd ?? 0;
		}
	}

	return costs;
}
