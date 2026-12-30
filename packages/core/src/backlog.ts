import type { Backlog, Try } from "@mira/contract/api";
import { OPEN_ISSUES_READ, type PullRequest, type Repository } from "@mira/contract/github";
import { keyOf } from "./tasks.ts";

// The open issues you may send to the factory: those it never started, in the projects it worked on (ADR-0025).
// O(n) in tries, pull requests and open issues, once per poll.
export function backlogsOf(
	tries: Try[],
	repositories: ReadonlyMap<string, Repository>,
	pullRequests: PullRequest[],
): Backlog[] {
	const worked = new Set(tries.map(({ project }) => project));
	const started = new Set(tries.map(keyOf));
	// They come newest first, and the last one in a Map wins. The factory's own count too.
	const closing = new Map(
		[...pullRequests]
			.reverse()
			.flatMap(({ work: { project, issues, pullRequest } }) =>
				issues.map((issue) => [keyOf({ project, issue }), pullRequest] as const),
			),
	);

	return [...repositories]
		.filter(([project]) => worked.has(project))
		.map(([project, { openIssues }]) => ({
			project,
			isCut: openIssues.length >= OPEN_ISSUES_READ,
			issues: openIssues
				.filter(({ issue }) => !started.has(keyOf({ project, issue })))
				.map(({ issue, title, author }) => ({
					issue,
					title,
					author,
					pullRequest: closing.get(keyOf({ project, issue })) ?? null,
				})),
		}));
}
