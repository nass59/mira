import type { Try } from "@mira/contract/api";

// Everything the factory did for one issue.
export type Task = {
	key: string;
	project: string;
	issue: string;
	title: string | null;
	// Oldest first.
	tries: Try[];
	// Says how the task stands: a new try replaces what the one before waited for.
	latest: Try;
};

export const isRunning = ({ state }: Try) => state === "working" || state === "paused";

export const keyOf = ({ project, issue }: Pick<Try, "project" | "issue">) => `${project}#${issue}`;

// From tries that come oldest first. The task whose latest try is the oldest comes first.
export function tasksOf(tries: Try[]): Task[] {
	const tasks = new Map<string, Task>();

	for (const latest of tries) {
		const { project, issue, title } = latest;
		const key = keyOf(latest);
		const before = tasks.get(key)?.tries ?? [];

		// A Map keeps the place of a key it already has.
		tasks.delete(key);
		tasks.set(key, { key, project, issue, title, tries: [...before, latest], latest });
	}

	return [...tasks.values()];
}
