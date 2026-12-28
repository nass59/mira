import type { Task } from "@mira/core/tasks";
import { RESULTS } from "./task-view.ts";

export type Filter = "all" | "merged" | "waiting" | "failed";

type Rule = { label: string; none: string; matches: (task: Task) => boolean };

// A failed task that waits for you matches two of them.
export const FILTERS: Record<Filter, Rule> = {
	all: { label: "All", none: "No task yet", matches: () => true },
	merged: {
		label: "Merged",
		none: "No merged task",
		matches: ({ latest }) => latest.state === "merged",
	},
	waiting: {
		label: "Waiting",
		none: "No task waits for you",
		matches: ({ latest }) => latest.needsYou,
	},
	failed: {
		label: "Failed",
		none: "No failed task",
		// Failed CI has the colour of what waits for you.
		matches: ({ latest }) => latest.state === "ci_failed" || RESULTS[latest.state].tone === "bad",
	},
};

export const isFilter = (value: string | null): value is Filter =>
	value !== null && Object.hasOwn(FILTERS, value);
