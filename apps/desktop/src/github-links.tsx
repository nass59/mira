import type { Try } from "@mira/contract/api";
import { mainActionOf } from "./task-view.ts";

// The shell opens these in the browser (tauri-plugin-opener), thanks to the <base target> in index.html.
export function IssueLink({ of: { project, issue } }: { of: Pick<Try, "project" | "issue"> }) {
	return (
		<a href={`https://github.com/${project}/issues/${issue}`} rel="noreferrer">
			Issue #{issue}
		</a>
	);
}

export function PullRequestLink({ of: { project, pullRequest } }: { of: Try }) {
	return pullRequest === null ? null : (
		<a href={`https://github.com/${project}/pull/${pullRequest}`} rel="noreferrer">
			PR #{pullRequest}
		</a>
	);
}

type MainLinkProps = { of: Pick<Try, "project" | "issue"> & { latest?: Try } };

// The one place on GitHub to go next.
export function MainLink({ of }: MainLinkProps) {
	const { label, path, isYours } = mainActionOf(of);

	return (
		<a
			className="main-link"
			data-yours={isYours}
			href={`https://github.com/${of.project}/${path}`}
			rel="noreferrer"
		>
			{label} <span aria-hidden="true">↗</span>
		</a>
	);
}
