import type { Changes } from "@mira/contract/api";
import { parseFiles, parseSize } from "@mira/contract/github";

export type ChangesOf = (project: string, pullRequest: number) => Promise<Changes>;

// GitHub's own limits.
const PAGE = 100;
const MAX_FILES = 3_000;

// `call` resolves with GitHub's JSON answer for a path of its REST API. Only the last answer is kept, in memory: the
// window asks again and again about the pull request on screen, and its files change only with a new commit.
export function openChanges(call: (path: string) => Promise<string>): ChangesOf {
	let last: { key: string; changes: Changes } | undefined;

	return async (project, pullRequest) => {
		const path = `repos/${project}/pulls/${pullRequest}`;
		const { head, ...size } = parseSize(await call(path));
		// The size too: the same commit changes less once the branch it goes into has a part of it.
		const key = JSON.stringify([path, head, size]);

		if (last?.key === key) {
			return last.changes;
		}

		// At most 30 calls at once, and a single one for most pull requests.
		const pages = Math.ceil(Math.min(size.fileCount, MAX_FILES) / PAGE);
		const answers = await Promise.all(
			Array.from({ length: pages }, (_, index) =>
				call(`${path}/files?per_page=${PAGE}&page=${index + 1}`),
			),
		);
		const changes = { head, ...size, files: answers.flatMap(parseFiles) };

		last = { key, changes };

		return changes;
	};
}
