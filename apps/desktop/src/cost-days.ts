import type { Step, Try } from "@mira/contract/api";
import { type Cost, costBy } from "./task-view.ts";

export const DAYS_SHOWN = 14;

// A step counts on the day it ended, as in "Spent today".
const dayOfStep = ({ endedAt, startedAt }: Step) => new Date(endedAt ?? startedAt).toDateString();

// The last days, today included, oldest first. By date and not by 24 hours, since a clock change makes a day longer.
function lastDays(now: number): string[] {
	const today = new Date(now);

	return Array.from({ length: DAYS_SHOWN }, (_, index) => {
		const ago = DAYS_SHOWN - 1 - index;

		return new Date(today.getFullYear(), today.getMonth(), today.getDate() - ago).toDateString();
	});
}

// The tries with only the steps of the last days.
export function recentOf(tries: Try[], now: number): Try[] {
	const days = new Set(lastDays(now));

	return tries.map((aTry) => ({
		...aTry,
		steps: aTry.steps.filter((step) => days.has(dayOfStep(step))),
	}));
}

export type Part = Cost & { key: string };

export type Day = { day: string; total: Cost; parts: Part[] };

// What each of the last days cost, by project. A day without any step is there too.
// O(n) in steps over all tries.
export function costDays(tries: Try[], now: number): Day[] {
	const days = new Map<string, Part[]>(lastDays(now).map((day) => [day, []]));
	const costs = costBy(tries, (step, { project }) => `${dayOfStep(step)}|${project}`);
	const order = [...new Set(tries.map(({ project }) => project))];

	for (const { key, ...cost } of costs) {
		const at = key.indexOf("|");

		days.get(key.slice(0, at))?.push({ key: key.slice(at + 1), ...cost });
	}

	return [...days].map(([day, parts]) => ({
		day,
		// The same order every day, so a colour keeps its place in the chart.
		parts: parts.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key)),
		total: {
			usd: parts.reduce((sum, part) => sum + part.usd, 0),
			unknown: parts.reduce((sum, part) => sum + part.unknown, 0),
		},
	}));
}

// Round amounts for the chart's lines, from 0 to the first one that covers `most`.
export function ticksOf(most: number): number[] {
	const least = Math.max(1, most / 4);
	const power = 10 ** Math.floor(Math.log10(least));
	const step = power * ([1, 2, 5].find((times) => times * power >= least) ?? 10);
	const count = Math.max(1, Math.ceil(most / step));

	return Array.from({ length: count + 1 }, (_, index) => index * step);
}
