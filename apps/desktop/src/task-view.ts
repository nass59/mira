import type { Action, Step, Task, TaskState } from "@mira/contract/api";
import { clock, duration, isSameDay, usd } from "./format.ts";

const STAGE_NAMES: Record<string, string> = {
	triage: "Triage",
	architect: "Architect",
	implement: "Implement",
	review: "Review",
	pr: "Pull request",
};

export const stageName = (stage: string) => STAGE_NAMES[stage] ?? stage;

// How long an agent may stay silent before the screen says so (PRD-0002).
const QUIET_MS = 5 * 60_000;

export const isRunning = ({ state }: Task) => state === "working" || state === "paused";

const sum = (steps: Step[]) => steps.reduce((total, step) => total + (step.costUsd ?? 0), 0);

// `unknown` counts the steps whose cost was never logged. A step still running is not one of them.
export type Cost = { usd: number; unknown: number };

// O(n) in steps over all tasks, on every tick of the clock while History is open.
export function costBy(
	tasks: Task[],
	keyOf: (step: Step, task: Task) => string,
): (Cost & { key: string })[] {
	const costs = new Map<string, Cost>();

	for (const task of tasks) {
		for (const step of task.steps) {
			const key = keyOf(step, task);
			const cost = costs.get(key) ?? { usd: 0, unknown: 0 };
			const isUnknown = step.costUsd === null && !isAtWork(task, step);

			costs.set(key, {
				usd: cost.usd + (step.costUsd ?? 0),
				unknown: cost.unknown + Number(isUnknown),
			});
		}
	}

	return [...costs].map(([key, cost]) => ({ key, ...cost }));
}

export const totalCost = (tasks: Task[]): Cost =>
	costBy(tasks, () => "all")[0] ?? { usd: 0, unknown: 0 };

export function amountText({ usd: known, unknown }: Cost): string {
	if (unknown === 0) {
		return usd(known);
	}

	return known === 0 ? "cost unknown" : `${usd(known)} + unknown`;
}

export function costText(task: Task): string {
	const total = totalCost([task]);
	const last = task.steps.at(-1);

	return last?.costUsd === null && isAtWork(task, last)
		? `${usd(total.usd)} + this step`
		: amountText(total);
}

const isAtWork = (task: Task, step: Step) => isRunning(task) && step === task.steps.at(-1);

export function costOn(tasks: Task[], day: number): number {
	const steps = tasks.flatMap((task) => task.steps);

	return sum(steps.filter((step) => step.endedAt !== null && isSameDay(step.endedAt, day)));
}

// The factory counts a day's tries over all projects, and one it refuses, which ends as it starts, does not count.
export const startedOn = (tasks: Task[], day: number) =>
	tasks.filter((task) => task.startedAt !== task.endedAt && isSameDay(task.startedAt, day)).length;

// Each project sets its own limits, and its latest task has the current ones. Undefined when none is known, or when
// the projects shown have different ones: the day has no single limit then.
export function dailyLimits(tasks: Task[], project: string | null) {
	const latest = new Map(
		tasks
			.filter((task) => project === null || task.project === project)
			.flatMap(({ project: name, dailyLimits: limits }) =>
				limits === null ? [] : [[name, limits] as const],
			),
	);
	const [first, ...others] = latest.values();

	return others.every((limits) => limits.usd === first?.usd && limits.tasks === first.tasks)
		? first
		: undefined;
}

export type StationState = "todo" | "current" | "done" | "again" | "skipped" | "broken";

export type Station = { stage: string; name: string; state: StationState; note: string };

// The factory's usual line, with the architect only for a task that had one, then any other stage a project's
// Blueprint has.
export function stationsOf(task: Task, now: number): Station[] {
	const used = task.steps.map((step) => step.stage);
	const usual = used.some((stage) => stage in STAGE_NAMES) ? Object.keys(STAGE_NAMES) : [];
	const line = usual.filter((stage) => stage !== "architect" || used.includes(stage));
	const stages = [...new Set([...line, ...used])];
	const at = stages.indexOf(used.at(-1) ?? "");
	const end = Date.parse(task.endedAt ?? "") || now;

	return stages.map((stage, index) => {
		const steps = task.steps.filter((step) => step.stage === stage);
		const state = stationState(task, steps, Math.sign(index - at));

		return { stage, name: stageName(stage), state, note: stationNote(state, steps, end) };
	});
}

// `side` places the station before (-1), at (0) or after (1) the task's latest step.
function stationState(task: Task, steps: Step[], side: number): StationState {
	if (steps.length === 0) {
		return side < 0 ? "skipped" : "todo";
	}

	if (side > 0) {
		return "again";
	}

	if (side < 0) {
		return "done";
	}

	if (task.state === "working" && steps.at(-1)?.endedAt === null) {
		return "current";
	}

	const broken: TaskState[] = ["failed", "handed_back", "stopped", "interrupted"];

	return broken.includes(task.state) ? "broken" : "done";
}

function stationNote(state: StationState, steps: Step[], end: number): string {
	const fixed: Partial<Record<StationState, string>> = {
		todo: "not started",
		skipped: "not needed",
		again: "runs again",
	};
	const note = fixed[state];

	if (note !== undefined) {
		return note;
	}

	const spent = steps.reduce(
		(total, step) => total + (Date.parse(step.endedAt ?? "") || end) - Date.parse(step.startedAt),
		0,
	);
	const cost = sum(steps);

	return cost === 0 ? duration(spent) : `${duration(spent)} · ${usd(cost)}`;
}

export const timesSentBack = (task: Task) =>
	task.steps.filter((step) => step.stage === "review" && step.next === "implement").length;

export type Live = { tone: "work" | "warn"; label: string; detail: string; age: string };

const VERBS: Record<string, string> = {
	Bash: "Running",
	Write: "Writing",
	Edit: "Editing",
	Read: "Reading",
	Skill: "Opening skill",
	ToolSearch: "Looking for a tool",
};

export function liveOf(task: Task, now: number): Live {
	if (task.state === "paused") {
		const detail = `starts again at ${clock(task.pausedUntil ?? now)}`;

		return { tone: "warn", label: "Paused by the usage limit", detail, age: "" };
	}

	if (task.state === "interrupted") {
		const detail = "The factory stopped during this task";

		return { tone: "warn", label: "Interrupted", detail, age: "" };
	}

	const step = task.steps.at(-1);

	if (step === undefined || step.endedAt !== null) {
		const label = step === undefined ? "Starting" : "Moving to the next step";

		return quietly({ label, detail: "", at: step?.endedAt ?? task.startedAt, now });
	}

	if (step.lastAction === null) {
		return quietly({ label: "Starting", detail: "", at: step.startedAt, now });
	}

	return quietly({ ...describe(step.lastAction), at: step.lastAction.at, now });
}

export function describe({ tool, summary }: Action): { label: string; detail: string } {
	if (tool.startsWith("browser_")) {
		const detail = `${tool.slice("browser_".length).replaceAll("_", " ")} ${summary}`.trim();

		return { label: "In the browser", detail };
	}

	return { label: VERBS[tool] ?? tool, detail: summary };
}

// Where a step led, in words.
export function outcomeOf(
	step: Step,
	task: Task,
): { text: string; tone: "work" | "warn" | "bad" | "ok" } {
	if (step.endedAt === null) {
		return isRunning(task) && step === task.steps.at(-1)
			? { text: "Working now", tone: "work" }
			: { text: "Stopped before it ended", tone: "bad" };
	}

	if (step.next === null) {
		return { text: "Failed", tone: "bad" };
	}

	if (step.stage === "review" && step.next === "implement") {
		return { text: "Sent back to implement", tone: "warn" };
	}

	if (step.next === "end") {
		return ["triage", "architect"].includes(step.stage)
			? { text: "Needs an answer from you", tone: "warn" }
			: { text: "Finished", tone: "ok" };
	}

	return { text: `Passed to ${stageName(step.next).toLowerCase()}`, tone: "ok" };
}

function quietly({
	label,
	detail,
	at,
	now,
}: {
	label: string;
	detail: string;
	at: string;
	now: number;
}): Live {
	const idle = now - Date.parse(at);
	const age = `${duration(idle)} ago`;

	return idle < QUIET_MS
		? { tone: "work", label, detail, age }
		: { tone: "warn", label: `Silent for ${duration(idle)}, last:`, detail: detail || label, age };
}

export const RESULTS: Record<TaskState, { label: string; tone: "work" | "you" | "ok" | "bad" }> = {
	working: { label: "Working", tone: "work" },
	paused: { label: "Paused", tone: "you" },
	interrupted: { label: "Interrupted", tone: "bad" },
	ci: { label: "Waiting for CI", tone: "work" },
	ci_failed: { label: "CI failed", tone: "you" },
	review: { label: "PR to review", tone: "you" },
	done: { label: "Done", tone: "ok" },
	needs_info: { label: "Needs an answer", tone: "you" },
	handed_back: { label: "Handed back", tone: "you" },
	failed: { label: "Failed", tone: "bad" },
	stopped: { label: "Stopped", tone: "bad" },
	merged: { label: "Merged", tone: "ok" },
	closed: { label: "Closed", tone: "bad" },
};

// When a task ended. The log of an interrupted one has no end: it ran until its last sign of life.
export function endOf({ startedAt, endedAt, steps }: Task): string {
	const step = steps.at(-1);

	return endedAt ?? step?.endedAt ?? step?.lastAction?.at ?? step?.startedAt ?? startedAt;
}

// Since when a task that ended waits for you: a draft pull request only does once it is ready, or its CI failed.
export const waitsSince = (task: Task) =>
	Math.max(
		...[endOf(task), task.readyAt, task.ciFailedAt].map((at) => Date.parse(at ?? task.startedAt)),
	);

export const ASKS: Partial<Record<TaskState, string>> = {
	review: "Review the pull request",
	ci_failed: "Fix the pull request: CI failed",
	needs_info: "Answer the question on the issue",
	handed_back: "Take over: the factory handed it back",
	failed: "Look at the failure",
	interrupted: "The factory stopped during this task",
};
