import type { Try } from "@mira/contract/api";
import type { MainAction } from "./task-view.ts";

// The shell opens these in the browser (tauri-plugin-opener), thanks to the <base target> in index.html.
export function IssueLink({ of: { project, issue } }: { of: Pick<Try, "project" | "issue"> }) {
	return (
		<a href={`https://github.com/${project}/issues/${issue}`} rel="noreferrer">
			Issue #{issue}
		</a>
	);
}

export function PullRequestLink({
	of: { project, pullRequest },
}: {
	of: Pick<Try, "project" | "pullRequest">;
}) {
	return pullRequest === null ? null : (
		<a href={`https://github.com/${project}/pull/${pullRequest}`} rel="noreferrer">
			PR #{pullRequest}
		</a>
	);
}

type MainLinkProps = { project: string; action: MainAction };

// The one place on GitHub to go next.
export function MainLink({ project, action: { label, path, isYours } }: MainLinkProps) {
	return (
		<a
			className="flex-none rounded-full bg-hover px-4.5 py-2 leading-5 font-semibold text-ink no-underline inset-ring inset-ring-line hover:bg-panel data-[yours=true]:bg-you data-[yours=true]:text-on-you data-[yours=true]:inset-ring-0 data-[yours=true]:hover:bg-[color-mix(in_oklab,var(--you),white_14%)]"
			data-main-link
			data-yours={isYours}
			href={`https://github.com/${project}/${path}`}
			rel="noreferrer"
		>
			{label} <span aria-hidden="true">↗</span>
		</a>
	);
}
