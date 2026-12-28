import type { Try } from "@mira/contract/api";
import { timeOfStep } from "./costs.ts";

export const DAYS_SHOWN = 14;

// In milliseconds. `to` is the first moment after it.
export type Period = { from: number; to: number };

// The last days, today included, and as many before them. By date and not by 24 hours, since a clock change makes a day
// longer.
export function periodsOf(now: number): { current: Period; before: Period } {
	const today = new Date(now);
	const midnight = (daysAgo: number) =>
		new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysAgo).getTime();
	const from = midnight(DAYS_SHOWN - 1);

	return {
		current: { from, to: midnight(-1) },
		before: { from: midnight(2 * DAYS_SHOWN - 1), to: from },
	};
}

export function isIn({ from, to }: Period, at: string): boolean {
	const time = Date.parse(at);

	return from <= time && time < to;
}

// The tries with only the steps of a period.
export const stepsIn = (tries: Try[], period: Period): Try[] =>
	tries.map((aTry) => ({
		...aTry,
		steps: aTry.steps.filter((step) => isIn(period, timeOfStep(step))),
	}));
