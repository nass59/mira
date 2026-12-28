import type { OutsideWork } from "@mira/contract/api";
import type { Log } from "@mira/contract/factory-log";
import type { PullRequest } from "@mira/contract/github";
import { opens } from "./tries.ts";

// Your pull requests in these projects, without the factory's. A log names its branch before it has a pull request,
// so the factory's is never here, not even for a moment or after a try that was cut short.
// O(n) in events over all logs, once per poll.
export function outsideOf(
	pullRequests: PullRequest[],
	projects: string[],
	logs: Log[],
): OutsideWork[] {
	const branches = new Set(
		logs.flatMap(({ events }) => {
			const opened = events.find(opens);

			return opened === undefined ? [] : [`${opened.project} ${opened.branch}`];
		}),
	);

	return pullRequests
		.filter(({ branch, work }) => !branches.has(`${work.project} ${branch}`))
		.map(({ work }) => work)
		.filter(({ project }) => projects.includes(project));
}
