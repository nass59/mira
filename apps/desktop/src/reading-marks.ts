import type { Snapshot } from "@mira/contract/api";
import { outsideKey } from "./outside-view.ts";

// The last commit you read of each open pull request, remembered on this Mac (ADR-0021). Losing one only shows all the
// changes again.
const STORE = "reading-marks";

// One per line, as "owner/repo#12 <commit>".
const read = () =>
	new Map(
		(localStorage.getItem(STORE) ?? "").split("\n").flatMap((line): [string, string][] => {
			const [key, commit] = line.split(" ");

			return key && commit ? [[key, commit]] : [];
		}),
	);

const write = (marks: Map<string, string>) =>
	localStorage.setItem(STORE, [...marks].map((mark) => mark.join(" ")).join("\n"));

export const markOf = (key: string): string | null => read().get(key) ?? null;

export const mark = (key: string, commit: string) => write(read().set(key, commit));

// Forgets those of pull requests that are merged or closed.
// O(n) in tries, a few thousand at most, for each new snapshot.
export function forgetClosed({ tries, outside, github }: Snapshot): void {
	const marks = read();

	// Until GitHub answered about every project, one that is missing may still be open.
	if (marks.size === 0 || github.answeredAt === null) {
		return;
	}

	const open = new Set(outside.map(outsideKey));
	const pullRequests = tries.flatMap(({ project, pullRequest, state }) =>
		pullRequest === null ? [] : [{ key: `${project}#${pullRequest}`, state }],
	);

	for (const { key } of pullRequests) {
		open.add(key);
	}

	for (const { key, state } of pullRequests) {
		if (state === "merged" || state === "closed") {
			open.delete(key);
		}
	}

	const kept = new Map([...marks].filter(([key]) => open.has(key)));

	if (kept.size < marks.size) {
		write(kept);
	}
}
