import type { Step, Task, TaskState } from "@mira/contract/api";
import type { FactoryEvent, Log } from "@mira/contract/factory-log";

type Opened = Extract<FactoryEvent, { type: "delivery.started" | "delivery.refused" }>;
type Finished = Extract<FactoryEvent, { type: "delivery.finished" }>;
type Started = Extract<FactoryEvent, { type: "run.started" }>;
type StepEvent = Extract<FactoryEvent, { type: "run.activity" | "run.finished" }>;

export const opens = (event: FactoryEvent): event is Opened =>
	event.type === "delivery.started" || event.type === "delivery.refused";

// O(n) in events over all logs. Logs come oldest first, so a pull request's opener is seen before its change rounds.
export function tasksFrom(logs: Log[], isAlive: (pid: number) => boolean): Task[] {
	const openers = new Map<string, Task>();

	return logs.flatMap(({ id, events }) => {
		const opened = events.find(opens);

		// Such as a lone gate.decided, whose Delivery was logged under another home folder.
		if (opened === undefined) {
			return [];
		}

		const task = taskFrom(id, opened, events, isAlive);
		const opener = openers.get(opened.branch);

		if (opener === undefined) {
			openers.set(opened.branch, task);

			return [task];
		}

		return [followOpener(task, opener)];
	});
}

// A change round works on the pull request another Delivery opened, and only that one's log says how it ended.
function followOpener(task: Task, opener: Task): Task {
	// Once the pull request is merged or closed, a round that was cut short asks nothing more of you.
	const isSettled = task.state === "interrupted" && opener.decidedAt !== null;

	return {
		...task,
		pullRequest: opener.pullRequest,
		readyAt: opener.readyAt,
		ciFailedAt: opener.ciFailedAt,
		decidedAt: opener.decidedAt,
		state: task.state === "done" || isSettled ? stateAfterRound(task, opener) : task.state,
	};
}

// A round pushes a commit, so a failure from before it is out of date: CI runs again.
function stateAfterRound({ endedAt }: Task, { state, ciFailedAt }: Task): TaskState {
	const isOutdated = Date.parse(ciFailedAt ?? "") < Date.parse(endedAt ?? "");

	return state === "ci_failed" && isOutdated ? "ci" : state;
}

function taskFrom(
	id: string,
	opened: Opened,
	events: FactoryEvent[],
	isAlive: (pid: number) => boolean,
): Task {
	const refused = opened.type === "delivery.refused";
	const task: Task = {
		id,
		project: opened.project,
		issue: opened.ticket,
		title: null,
		state: refused ? "handed_back" : "working",
		startedAt: opened.ts,
		endedAt: refused ? opened.ts : null,
		pausedUntil: null,
		readyAt: null,
		ciFailedAt: null,
		decidedAt: null,
		pullRequest: null,
		needsYou: false,
		dailyLimits: opened.type === "delivery.started" ? dailyLimitsOf(opened.caps) : null,
		steps: [],
	};

	for (const event of events) {
		apply(task, event);
	}

	if (task.state === "review" && task.readyAt === null && events.some(isDraft)) {
		task.state = task.ciFailedAt === null ? "ci" : "ci_failed";
	}

	const running = opened.type === "delivery.started" && isAlive(opened.pid ?? 0);

	// A decision on its pull request settles a Delivery that was cut short.
	return task.endedAt === null && task.decidedAt === null && !running
		? { ...task, state: "interrupted" }
		: task;
}

const isDraft = (event: FactoryEvent) => event.type === "pr.opened" && event.draft === true;

function apply(task: Task, event: FactoryEvent): void {
	switch (event.type) {
		case "run.started":
			task.state = "working";
			task.pausedUntil = null;
			task.steps.push(newStep(event));
			break;
		case "delivery.paused":
			task.state = "paused";
			task.pausedUntil = event.until;
			break;
		case "pr.opened":
			task.pullRequest = event.number;
			break;
		case "pr.ready":
			task.readyAt = event.ts;
			task.ciFailedAt = null;
			break;
		case "ci.rerun":
			task.ciFailedAt = null;
			break;
		case "ci.failed":
			task.ciFailedAt = event.ts;
			break;
		case "delivery.finished":
			task.state = endState(event.outcome, task.pullRequest);
			task.endedAt = event.ts;
			task.pausedUntil = null;
			break;
		case "gate.decided":
			task.state = event.decision === "approved" ? "merged" : "closed";
			task.decidedAt = event.ts;
			// An interrupted Delivery may have opened it without logging so.
			task.pullRequest = event.pullRequest?.number ?? task.pullRequest;
			break;
		case "run.activity":
		case "run.finished":
			applyToStep(task.steps.at(-1), event);
			break;
		case "delivery.started":
		case "delivery.refused":
		case "checks.finished":
			break;
	}
}

function endState(outcome: Finished["outcome"], pullRequest: number | null): TaskState {
	return outcome === "done" && pullRequest !== null ? "review" : outcome;
}

function dailyLimitsOf(caps: { dayUsd: number; deliveriesPerDay: number } | undefined) {
	return caps === undefined ? null : { usd: caps.dayUsd, tasks: caps.deliveriesPerDay };
}

function newStep({ stage, ts, model, skills }: Started): Step {
	return {
		stage,
		startedAt: ts,
		model: model ?? null,
		endedAt: null,
		costUsd: null,
		next: null,
		lastAction: null,
		skills: [],
		givenSkills: skills ?? [],
	};
}

function applyToStep(step: Step | undefined, event: StepEvent): void {
	if (step === undefined) {
		return;
	}

	if (event.type === "run.finished") {
		step.endedAt = event.ts;
		step.costUsd = event.costUsd ?? null;
		step.next = event.failure ? null : (event.next ?? null);

		return;
	}

	step.lastAction = { at: event.ts, tool: event.tool, summary: event.summary };

	if (event.tool === "Skill" && !step.skills.includes(event.summary)) {
		step.skills.push(event.summary);
	}
}
