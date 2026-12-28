import type { Step, Try } from "@mira/contract/api";
import { isRunning } from "./tasks.ts";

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

export const isAtWork = (aTry: Try, step: Step) => isRunning(aTry) && step === aTry.steps.at(-1);

// A step counts when it ended, as in "Spent today".
export const timeOfStep = ({ endedAt, startedAt }: Step) => endedAt ?? startedAt;
