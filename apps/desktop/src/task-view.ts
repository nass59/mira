import type { Action, Step, Try, TryState } from "@mira/contract/api";
import type { Task } from "@mira/core/tasks";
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

export const isRunning = ({ state }: Try) => state === "working" || state === "paused";

const sum = (steps: Step[]) => steps.reduce((total, step) => total + (step.costUsd ?? 0), 0);

// `unknown` counts the steps whose cost was never logged. A step still running is not one of them.
export type Cost = { usd: number; unknown: number };

// O(n) in steps over all tries, on every tick of the clock while History is open.
export function costBy(
	tries: Try[],
	keyOf: (step: Step, aTry: Try) => string,
): (Cost & { key: string })[] {
	const costs = new Map<string, Cost>();

	for (const aTry of tries) {
		for (const step of aTry.steps) {
			const key = keyOf(step, aTry);
			const cost = costs.get(key) ?? { usd: 0, unknown: 0 };
			const isUnknown = step.costUsd === null && !isAtWork(aTry, step);

			costs.set(key, {
				usd: cost.usd + (step.costUsd ?? 0),
				unknown: cost.unknown + Number(isUnknown),
			});
		}
	}

	return [...costs].map(([key, cost]) => ({ key, ...cost }));
}

export const totalCost = (tries: Try[]): Cost =>
	costBy(tries, () => "all")[0] ?? { usd: 0, unknown: 0 };

export function amountText({ usd: known, unknown }: Cost): string {
	if (unknown === 0) {
		return usd(known);
	}

	return known === 0 ? "cost unknown" : `${usd(known)} + unknown`;
}

export function costText(tries: Try[]): string {
	const total = totalCost(tries);
	const latest = tries.at(-1);
	const last = latest?.steps.at(-1);

	return latest !== undefined && last?.costUsd === null && isAtWork(latest, last)
		? `${usd(total.usd)} + this step`
		: amountText(total);
}

export const spentOn = ({ tries }: Task) =>
	tries.length === 1 ? costText(tries) : `${costText(tries)}, ${tries.length} tries`;

// It works on the pull request an earlier try opened.
export const isChangeRound = ({ pullRequest }: Try, earlier: Try[]) =>
	pullRequest !== null && earlier.some((aTry) => aTry.pullRequest === pullRequest);

const isAtWork = (aTry: Try, step: Step) => isRunning(aTry) && step === aTry.steps.at(-1);

export function costOn(tries: Try[], day: number): number {
	const steps = tries.flatMap((aTry) => aTry.steps);

	return sum(steps.filter((step) => step.endedAt !== null && isSameDay(step.endedAt, day)));
}

// The factory counts a day's tries over all projects, and one it refuses, which ends as it starts, does not count.
export const startedOn = (tries: Try[], day: number) =>
	tries.filter((aTry) => aTry.startedAt !== aTry.endedAt && isSameDay(aTry.startedAt, day)).length;

// Each project sets its own limits, and its latest try has the current ones. Undefined when none is known, or when
// the projects shown have different ones: the day has no single limit then.
export function dailyLimits(tries: Try[], project: string | null) {
	const latest = new Map(
		tries
			.filter((aTry) => project === null || aTry.project === project)
			.flatMap(({ project: name, dailyLimits: limits }) =>
				limits === null ? [] : [[name, limits] as const],
			),
	);
	const [first, ...others] = latest.values();

	return others.every((limits) => limits.usd === first?.usd && limits.tries === first.tries)
		? first
		: undefined;
}

export type StationState = "todo" | "current" | "done" | "again" | "skipped" | "broken";

export type Station = { stage: string; name: string; state: StationState; note: string };

// The factory's usual line, with the architect only for a try that had one, then any other stage a project's
// Blueprint has.
export function stationsOf(aTry: Try, now: number): Station[] {
	const used = aTry.steps.map((step) => step.stage);
	const usual = used.some((stage) => stage in STAGE_NAMES) ? Object.keys(STAGE_NAMES) : [];
	const line = usual.filter((stage) => stage !== "architect" || used.includes(stage));
	const stages = [...new Set([...line, ...used])];
	const at = stages.indexOf(used.at(-1) ?? "");
	const end = Date.parse(aTry.endedAt ?? "") || now;

	return stages.map((stage, index) => {
		const steps = aTry.steps.filter((step) => step.stage === stage);
		const state = stationState(aTry, steps, Math.sign(index - at));

		return { stage, name: stageName(stage), state, note: stationNote(state, steps, end) };
	});
}

// `side` places the station before (-1), at (0) or after (1) the try's latest step.
function stationState(aTry: Try, steps: Step[], side: number): StationState {
	if (steps.length === 0) {
		return side < 0 ? "skipped" : "todo";
	}

	if (side > 0) {
		return "again";
	}

	if (side < 0) {
		return "done";
	}

	if (aTry.state === "working" && steps.at(-1)?.endedAt === null) {
		return "current";
	}

	const broken: TryState[] = ["failed", "handed_back", "stopped", "interrupted"];

	return broken.includes(aTry.state) ? "broken" : "done";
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

export const timesSentBack = (aTry: Try) =>
	aTry.steps.filter((step) => step.stage === "review" && step.next === "implement").length;

export type Live = { tone: "work" | "warn"; label: string; detail: string; age: string };

const VERBS: Record<string, string> = {
	Bash: "Running",
	Write: "Writing",
	Edit: "Editing",
	Read: "Reading",
	Skill: "Opening skill",
	ToolSearch: "Looking for a tool",
};

export function liveOf(aTry: Try, now: number): Live {
	if (aTry.state === "paused") {
		const detail = `starts again at ${clock(aTry.pausedUntil ?? now)}`;

		return { tone: "warn", label: "Paused by the usage limit", detail, age: "" };
	}

	if (aTry.state === "interrupted") {
		const detail = "The factory stopped during this task";

		return { tone: "warn", label: "Interrupted", detail, age: "" };
	}

	const step = aTry.steps.at(-1);

	if (step === undefined || step.endedAt !== null) {
		const label = step === undefined ? "Starting" : "Moving to the next step";

		return quietly({ label, detail: "", at: step?.endedAt ?? aTry.startedAt, now });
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
	aTry: Try,
): { text: string; tone: "work" | "warn" | "bad" | "ok" } {
	if (step.endedAt === null) {
		return isRunning(aTry) && step === aTry.steps.at(-1)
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

export const RESULTS: Record<TryState, { label: string; tone: "work" | "you" | "ok" | "bad" }> = {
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

// When a try ended. The log of an interrupted one has no end: it ran until its last sign of life.
export function endOf({ startedAt, endedAt, steps }: Try): string {
	const step = steps.at(-1);

	return endedAt ?? step?.endedAt ?? step?.lastAction?.at ?? step?.startedAt ?? startedAt;
}

// Since when a try that ended waits for you: a draft pull request only does once it is ready, or its CI failed.
export const waitsSince = (aTry: Try) =>
	Math.max(
		...[endOf(aTry), aTry.readyAt, aTry.ciFailedAt].map((at) => Date.parse(at ?? aTry.startedAt)),
	);

// GitHub knows when a pull request was merged or closed.
export const finishedAt = (aTry: Try) => Date.parse(aTry.decidedAt ?? endOf(aTry));

// The states where the pull request, not the issue, is the place to go.
const ON_PULL_REQUEST: ReadonlySet<TryState> = new Set([
	"review",
	"ci",
	"ci_failed",
	"done",
	"merged",
	"closed",
]);

// `path` is within the project on GitHub. A labelled issue has no try yet.
export function mainActionOf({ issue, latest }: { issue: string; latest?: Try }) {
	const isYours = latest?.needsYou ?? false;

	if (latest && latest.pullRequest !== null && ON_PULL_REQUEST.has(latest.state)) {
		const verb = isYours && latest.state === "review" ? "Review" : "Open";

		return {
			label: `${verb} PR #${latest.pullRequest}`,
			path: `pull/${latest.pullRequest}`,
			isYours,
		};
	}

	const verb = isYours && latest?.state === "needs_info" ? "Answer on" : "Open";

	return { label: `${verb} issue #${issue}`, path: `issues/${issue}`, isYours };
}

export const ASKS: Partial<Record<TryState, string>> = {
	review: "Review the pull request",
	ci_failed: "Fix the pull request: CI failed",
	needs_info: "Answer the question on the issue",
	handed_back: "Take over: the factory handed it back",
	failed: "Look at the failure",
	interrupted: "The factory stopped during this task",
};
