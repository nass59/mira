import type { Task } from "@mira/contract/api";
import type { Log } from "@mira/contract/factory-log";
import { opens, tasksFrom } from "./tasks.ts";

export const DAY_MS = 24 * 60 * 60_000;

// The logs with an event in the last 24 hours, and the older ones they build on: only the log of a pull request's
// opener says how a change round on it ended.
export function recentLogs(logs: Log[], now: number): Log[] {
	// Any event, as a decision from GitHub comes last but may be older than the one before it.
	const isRecent = ({ events }: Log) =>
		events.some((event) => Date.parse(event.ts) >= now - DAY_MS);
	const branches = new Set(logs.filter(isRecent).map(branchOf));

	return logs.filter((log) => isRecent(log) || branches.has(branchOf(log)));
}

const branchOf = ({ events }: Log) => events.find(opens)?.branch;

const until = (moment: number, { id, events }: Log): Log => ({
	id,
	events: events.filter((event) => Date.parse(event.ts) <= moment),
});

export const logsAt = (logs: Log[], moment: number): Log[] => logs.map((log) => until(moment, log));

// The tasks as they were at a moment, from the same rules as now, over the logs written until then. A task without
// a recent log has not changed since. GitHub keeps no such past: a task that ended counts as waiting for you until
// a new try or a decision on its pull request.
// O(n) in events of the last day, on each step of a replay: about 700 on a busy one.
export function tasksAt(logs: Log[], live: Task[], moment: number): Task[] {
	const recent = new Set(logs.map((log) => log.id));
	const past = new Map(
		tasksFrom(logsAt(logs, moment), () => true).map((task) => [task.id, task] as const),
	);
	const tasks = live
		.filter((task) => Date.parse(task.startedAt) <= moment)
		.map((task) => {
			const then = past.get(task.id);

			return then === undefined || !recent.has(task.id)
				? task
				: { ...then, title: task.title, state: stateThen(then, task) };
		});
	const latest = new Map(tasks.map((task) => [`${task.project}#${task.issue}`, task.id]));

	return tasks.map((task) =>
		past.has(task.id)
			? {
					...task,
					needsYou:
						WAITS.has(task.state) && latest.get(`${task.project}#${task.issue}`) === task.id,
				}
			: task,
	);
}

const WAITS: ReadonlySet<Task["state"]> = new Set([
	"review",
	"ci_failed",
	"needs_info",
	"handed_back",
	"failed",
	"interrupted",
]);

// A cut log has no end, which must not read as a task that still works once nothing more was ever logged.
function stateThen(then: Task, live: Task): Task["state"] {
	const isAtItsEnd =
		then.steps.length === live.steps.length &&
		then.steps.at(-1)?.lastAction?.at === live.steps.at(-1)?.lastAction?.at;

	return live.state === "interrupted" && isAtItsEnd ? "interrupted" : then.state;
}
