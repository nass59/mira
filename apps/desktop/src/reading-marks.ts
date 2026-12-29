import type { ChangedFile, Snapshot } from "@mira/contract/api";
import { outsideKey } from "./outside-view.ts";

// What you read of each open pull request, remembered on this Mac (ADR-0021). Losing it only shows all the changes again,
// with no file marked as reviewed.
type Store = "reading-marks" | "reviewed-files";

// One per line: "owner/repo#12 <commit>" for the last commit you read, "owner/repo#12/<path> <content id>" for a file.
const read = (store: Store) =>
	new Map(
		(localStorage.getItem(store) ?? "").split("\n").flatMap((line): [string, string][] => {
			const [key, commit] = line.split(" ");

			return key && commit ? [[key, commit]] : [];
		}),
	);

const write = (store: Store, marks: Map<string, string>) =>
	localStorage.setItem(store, [...marks].map((mark) => mark.join(" ")).join("\n"));

export const markOf = (key: string): string | null => read("reading-marks").get(key) ?? null;

export const mark = (key: string, commit: string) =>
	write("reading-marks", read("reading-marks").set(key, commit));

type FileId = Pick<ChangedFile, "path" | "contentId">;

// Encoded, as a path may hold spaces.
const fileKey = (pullRequest: string, path: string) => `${pullRequest}/${encodeURIComponent(path)}`;

export const reviewedFiles = () => read("reviewed-files");

// Not once its content is another one.
export const isReviewed = (
	marks: Map<string, string>,
	pullRequest: string,
	{ path, contentId }: FileId,
) => contentId !== null && marks.get(fileKey(pullRequest, path)) === contentId;

// Gives all the marks, with this one set or taken away.
export function review(pullRequest: string, { path, contentId }: FileId, isDone: boolean) {
	const marks = reviewedFiles();
	const key = fileKey(pullRequest, path);

	if (isDone && contentId !== null) {
		marks.set(key, contentId);
	} else {
		marks.delete(key);
	}

	write("reviewed-files", marks);

	return marks;
}

// Forgets those of pull requests that are merged or closed.
// O(n) in tries and marks, a few thousand at most, for each new snapshot.
export function forgetClosed({ tries, outside, github }: Snapshot): void {
	const commits = read("reading-marks");
	const files = reviewedFiles();

	// Until GitHub answered about every project, one that is missing may still be open.
	if ((commits.size === 0 && files.size === 0) || github.answeredAt === null) {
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

	keepOpen("reading-marks", commits, open);
	keepOpen("reviewed-files", files, open);
}

function keepOpen(store: Store, marks: Map<string, string>, open: Set<string>) {
	const kept = new Map([...marks].filter(([key]) => open.has(pullRequestOf(key))));

	if (kept.size < marks.size) {
		write(store, kept);
	}
}

// Without the path of a file.
const pullRequestOf = (key: string) => key.replace(/(#\d+)\/.*$/, "$1");
