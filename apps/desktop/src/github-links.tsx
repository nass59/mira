import type { Task } from "@mira/contract/api";

// The shell opens these in the browser (tauri-plugin-opener), thanks to the <base target> in index.html.
export function IssueLink({ task: { project, issue } }: { task: Pick<Task, "project" | "issue"> }) {
	return (
		<a href={`https://github.com/${project}/issues/${issue}`} rel="noreferrer">
			Issue #{issue}
		</a>
	);
}

export function PullRequestLink({ task: { project, pullRequest } }: { task: Task }) {
	return pullRequest === null ? null : (
		<a href={`https://github.com/${project}/pull/${pullRequest}`} rel="noreferrer">
			PR #{pullRequest}
		</a>
	);
}
