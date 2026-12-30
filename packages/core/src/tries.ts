import type { Blueprint, Step, Try, TryState } from "@mira/contract/api";
import type { FactoryEvent, Log } from "@mira/contract/factory-log";
import { guessBlueprint } from "./blueprint.ts";

type Opened = Extract<FactoryEvent, { type: "delivery.started" | "delivery.refused" }>;
type Finished = Extract<FactoryEvent, { type: "delivery.finished" }>;
type Started = Extract<FactoryEvent, { type: "run.started" }>;
type StepEvent = Extract<FactoryEvent, { type: "run.activity" | "run.finished" }>;

export const opens = (event: FactoryEvent): event is Opened =>
	event.type === "delivery.started" || event.type === "delivery.refused";

// O(n) in events over all logs. Logs come oldest first, so a pull request's opener is seen before its change rounds.
export function triesFrom(logs: Log[], isAlive: (pid: number) => boolean): Try[] {
	const openers = new Map<string, Try>();

	const tries = logs.flatMap(({ id, events }) => {
		const opened = events.find(opens);

		// Such as a lone gate.decided, whose Delivery was logged under another home folder.
		if (opened === undefined) {
			return [];
		}

		const aTry = tryFrom(id, opened, events, isAlive);
		const opener = openers.get(opened.branch);

		if (opener === undefined) {
			openers.set(opened.branch, aTry);

			return [aTry];
		}

		return [followOpener(aTry, opener)];
	});

	return withGuesses(tries);
}

// The Blueprint of a try whose log does not say it, until `withGuesses`.
const UNKNOWN: Blueprint = { isGuess: true, start: null, stages: [] };

// Guesses one Blueprint per project, from all its tries whose log does not say it.
// O(projects × tries), a few of the first.
function withGuesses(tries: Try[]): Try[] {
	const unknown = tries.filter(({ blueprint }) => blueprint.isGuess);
	const guesses = new Map(
		[...new Set(unknown.map(({ project }) => project))].map((name) => [
			name,
			guessBlueprint(unknown.filter(({ project }) => project === name)),
		]),
	);

	return tries.map((aTry) =>
		aTry.blueprint.isGuess ? { ...aTry, blueprint: guesses.get(aTry.project) ?? UNKNOWN } : aTry,
	);
}

function blueprintOf(opened: Opened): Blueprint {
	if (
		opened.type === "delivery.refused" ||
		opened.start === undefined ||
		opened.stages === undefined
	) {
		return UNKNOWN;
	}

	const stages = opened.stages.map(({ name, to }) => ({ name, to: to.map(({ stage }) => stage) }));

	return { isGuess: false, start: opened.start, stages };
}

const GAVE_UP: ReadonlySet<TryState> = new Set<TryState>(["interrupted", "handed_back", "failed"]);

// A change round works on the pull request another Delivery opened, and only that one's log says how it ended.
function followOpener(aTry: Try, opener: Try): Try {
	// Once the pull request is merged or closed, a round that did not get through asks nothing more of you.
	const isSettled = GAVE_UP.has(aTry.state) && opener.decidedAt !== null;

	return {
		...aTry,
		pullRequest: opener.pullRequest,
		readyAt: opener.readyAt,
		ciFailedAt: opener.ciFailedAt,
		decidedAt: opener.decidedAt,
		state: aTry.state === "done" || isSettled ? stateAfterRound(aTry, opener) : aTry.state,
	};
}

// A round pushes a commit, so a failure from before it is out of date: CI runs again.
function stateAfterRound({ endedAt }: Try, { state, ciFailedAt }: Try): TryState {
	const isOutdated = Date.parse(ciFailedAt ?? "") < Date.parse(endedAt ?? "");

	return state === "ci_failed" && isOutdated ? "ci" : state;
}

function tryFrom(
	id: string,
	opened: Opened,
	events: FactoryEvent[],
	isAlive: (pid: number) => boolean,
): Try {
	const refused = opened.type === "delivery.refused";
	const aTry: Try = {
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
		lines: null,
		splitInto: [],
		needsYou: false,
		dailyLimits: opened.type === "delivery.started" ? dailyLimitsOf(opened.caps) : null,
		blueprint: blueprintOf(opened),
		steps: [],
	};

	for (const event of events) {
		apply(aTry, event);
	}

	if (aTry.state === "review" && aTry.readyAt === null && events.some(isDraft)) {
		aTry.state = aTry.ciFailedAt === null ? "ci" : "ci_failed";
	}

	const running = opened.type === "delivery.started" && isAlive(opened.pid ?? 0);

	// A decision on its pull request settles a Delivery that was cut short.
	return aTry.endedAt === null && aTry.decidedAt === null && !running
		? { ...aTry, state: "interrupted" }
		: aTry;
}

const isDraft = (event: FactoryEvent) => event.type === "pr.opened" && event.draft === true;

function apply(aTry: Try, event: FactoryEvent): void {
	switch (event.type) {
		case "run.started":
			aTry.state = "working";
			aTry.pausedUntil = null;
			aTry.steps.push(newStep(event));
			break;
		case "slices.created":
			aTry.splitInto = event.tickets.map((issue) => ({ issue, title: null, isClosed: false }));
			break;
		case "delivery.paused":
			aTry.state = "paused";
			aTry.pausedUntil = event.until;
			break;
		case "pr.opened":
			aTry.pullRequest = event.number;
			break;
		case "pr.ready":
			aTry.readyAt = event.ts;
			aTry.ciFailedAt = null;
			break;
		case "ci.rerun":
			aTry.ciFailedAt = null;
			break;
		case "ci.failed":
			aTry.ciFailedAt = event.ts;
			break;
		case "delivery.finished":
			aTry.state = endState(event.outcome, aTry);
			aTry.endedAt = event.ts;
			aTry.pausedUntil = null;
			break;
		case "gate.decided":
			aTry.state = event.decision === "approved" ? "merged" : "closed";
			aTry.decidedAt = event.ts;
			// An interrupted Delivery may have opened it without logging so.
			aTry.pullRequest = event.pullRequest?.number ?? aTry.pullRequest;
			break;
		case "run.activity":
		case "run.finished":
			applyToStep(aTry.steps.at(-1), event);
			break;
		case "delivery.started":
		case "delivery.refused":
		case "checks.finished":
			break;
	}
}

function endState(outcome: Finished["outcome"], { pullRequest, splitInto }: Try): TryState {
	// The factory has no outcome of its own for a split.
	if (outcome === "needs_info" && splitInto.length > 0) {
		return "split";
	}

	return outcome === "done" && pullRequest !== null ? "review" : outcome;
}

function dailyLimitsOf(caps: { dayUsd: number; deliveriesPerDay: number } | undefined) {
	return caps === undefined ? null : { usd: caps.dayUsd, tries: caps.deliveriesPerDay };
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
