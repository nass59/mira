import type { Try } from "@mira/contract/api";
import { canSendBack, isSentBack } from "./blueprint.ts";
import { type Cost, totalCost } from "./costs.ts";
import { isIn, type Period, periodsOf, stepsIn } from "./periods.ts";
import type { Task } from "./tasks.ts";

// `amount` is the task's part in the value: 1 or 0 for a share, or milliseconds.
export type Counted = { task: Task; amount: number };

// Null when there is no task to count.
export type Measure = { value: number | null; counted: Counted[] };

export type Results = {
	// Dollars. `spent` is on every task, and only the merged ones are counted.
	costPerMerged: { value: number | null; counted: Task[]; spent: Cost };
	// These three are shares, from 0 to 1.
	mergedInOneTry: Measure;
	stoppedToAsk: Measure;
	sentBack: Measure;
	// Milliseconds.
	timeToDecide: Measure;
};

// What the factory gave in the last days, and in as many before them.
// O(n) in steps over all tries, on every tick of the clock while Results is open.
export function resultsOf(tasks: Task[], now: number): { current: Results; before: Results } {
	const { current, before } = periodsOf(now);

	return { current: resultsIn(tasks, current), before: resultsIn(tasks, before) };
}

function resultsIn(tasks: Task[], period: Period): Results {
	const merged = tasks.flatMap((task) => {
		const at = lastDecision(task, period, ["merged"])?.decidedAt;

		return at ? [{ task, at }] : [];
	});
	const spent = totalCost(
		stepsIn(
			tasks.flatMap(({ tries }) => tries),
			period,
		),
	);

	return {
		costPerMerged: {
			value: merged.length === 0 ? null : spent.usd / merged.length,
			counted: merged.map(({ task }) => task),
			spent,
		},
		mergedInOneTry: shareOf(
			merged.map(({ task, at }) => ({ task, isHit: triesUntil(task, at) === 1 })),
		),
		stoppedToAsk: shareOf(
			tasks
				.filter((task) => startsIn(period, startedTries(task)[0]))
				.map((task) => ({ task, isHit: task.tries.some(asked) })),
		),
		sentBack: shareOf(
			tasks
				.filter((task) => startsIn(period, stepsThatCanSendBack(task)[0]))
				.map((task) => ({
					task,
					isHit: task.tries.some((aTry) => aTry.steps.some((step) => isSentBack(step, aTry))),
				})),
		),
		timeToDecide: timeToDecide(tasks, period),
	};
}

// The factory counts no try it refused, which ends as it starts.
const startedTries = ({ tries }: Task) =>
	tries.filter(({ startedAt, endedAt }) => startedAt !== endedAt);

const triesUntil = (task: Task, at: string) =>
	startedTries(task).filter(({ startedAt }) => Date.parse(startedAt) <= Date.parse(at)).length;

const startsIn = (period: Period, first: { startedAt: string } | undefined) =>
	first !== undefined && isIn(period, first.startedAt);

const stepsThatCanSendBack = ({ tries }: Task) =>
	tries.flatMap(({ steps, blueprint }) =>
		steps.filter(({ stage }) => canSendBack(stage, blueprint)),
	);

// The factory may ask about a split too, but the split itself asked nothing.
const asked = ({ state, splitInto }: Try) => state === "needs_info" && splitInto.length === 0;

function lastDecision({ tries }: Task, period: Period, states: Try["state"][]): Try | undefined {
	return tries
		.filter(({ state }) => states.includes(state))
		.filter(({ decidedAt }) => decidedAt !== null && isIn(period, decidedAt))
		.at(-1);
}

function shareOf(tasks: { task: Task; isHit: boolean }[]): Measure {
	const counted = tasks.map(({ task, isHit }) => ({ task, amount: Number(isHit) }));
	const hits = counted.filter(({ amount }) => amount === 1).length;

	return { value: counted.length === 0 ? null : hits / counted.length, counted };
}

function timeToDecide(tasks: Task[], period: Period): Measure {
	const counted = tasks.flatMap((task) => {
		const amount = decisionTime(task, lastDecision(task, period, ["merged", "closed"]));

		return amount === undefined ? [] : [{ task, amount }];
	});

	return { value: medianOf(counted.map(({ amount }) => amount)), counted };
}

// Undefined when the log does not say since when it was ready.
// ponytail: one opened ready counts from the end of its try, a few seconds later. So does a draft you marked ready
// yourself, which the log does not tell apart.
function decisionTime({ tries }: Task, decided: Try | undefined): number | undefined {
	const opener = tries.find(
		({ pullRequest }) => pullRequest !== null && pullRequest === decided?.pullRequest,
	);
	const time =
		Date.parse(decided?.decidedAt ?? "") - Date.parse(opener?.readyAt ?? opener?.endedAt ?? "");

	return time >= 0 ? time : undefined;
}

function medianOf(values: number[]): number | null {
	const sorted = [...values].sort((a, b) => a - b);
	const middle = sorted.length / 2;
	const [low, high] = [sorted[Math.ceil(middle) - 1], sorted[Math.floor(middle)]];

	return low === undefined || high === undefined ? null : (low + high) / 2;
}
