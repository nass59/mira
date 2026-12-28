import type { GitHubStatus, QueuedIssue, TryState } from "@mira/contract/api";
import type { Task } from "@mira/core/tasks";
import { CopyCommand } from "./copy-command.tsx";
import { duration, projectName } from "./format.ts";
import { freshnessOf, lastChecked } from "./status-line.tsx";
import { TaskButton } from "./task-button.tsx";
import { IssueLink, PullRequestLink } from "./github-links.tsx";
import { ASKS, waitsSince } from "./task-view.ts";

// The states that ask you to act on the pull request.
const HAS_PULL_REQUEST: ReadonlySet<TryState> = new Set(["review", "ci_failed"]);

type WaitingProps = {
	tasks: Task[];
	github: GitHubStatus;
	now: number;
	onOpen: (key: string) => void;
};

// The one that waited longest comes first.
export function WaitingForYou({ tasks, github, now, onOpen }: WaitingProps) {
	const waiting = tasks
		.filter(({ latest }) => latest.needsYou)
		.sort((a, b) => waitsSince(a.latest) - waitsSince(b.latest));

	return (
		<section aria-labelledby="waiting">
			<h2 id="waiting">
				Waiting for you <Count of={waiting.length} />
			</h2>
			<Certainty github={github} now={now} isEmpty={waiting.length === 0} />
			{waiting.length === 0 ? null : (
				<ul className="panel asks">
					{waiting.map((task) => (
						<li key={task.key} data-tone="you">
							<strong>{ASKS[task.latest.state]}</strong>
							<TaskButton task={task} onOpen={onOpen} />
							<p className="muted">
								{projectName(task.project)}, for {duration(now - waitsSince(task.latest))}
							</p>
							{task.latest.state === "interrupted" ? <CopyCommand command="factory dev" /> : null}
							<p className="row-links">
								{HAS_PULL_REQUEST.has(task.latest.state) ? (
									<PullRequestLink of={task.latest} />
								) : null}
								<IssueLink of={task} />
							</p>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}

type CertaintyProps = { github: GitHubStatus; now: number; isEmpty: boolean };

// Whether the list can be trusted. It says nothing beside a list that can.
function Certainty({ github, now, isEmpty }: CertaintyProps) {
	const freshness = freshnessOf(github, now);

	if (freshness === "silent") {
		return <p className="notice">Can't check GitHub. {lastChecked(github, now)}</p>;
	}

	return isEmpty ? <p className="panel empty">{EMPTY[freshness]}</p> : null;
}

const EMPTY = {
	none: "No task has run yet.",
	checking: "Checking GitHub…",
	fresh: "All clear. Nothing needs you.",
};

type UpNextProps = {
	queue: QueuedIssue[];
	factoryOn: boolean;
	// Projects GitHub gave nothing for, and whether that is all of them.
	unread: string[];
	allUnread: boolean;
	isFresh: boolean;
};

export function UpNext({ queue, factoryOn, unread, allUnread, isFresh }: UpNextProps) {
	return (
		<section aria-labelledby="next">
			<h2 id="next">
				Up next <Count of={queue.length} />
			</h2>
			{queue.length === 0 && !allUnread ? (
				<p className="panel empty">
					{isFresh ? "No labelled issue is waiting to start." : "Unknown until GitHub answers."}
				</p>
			) : null}
			{queue.length === 0 || factoryOn ? null : (
				<div className="notice">
					<p>
						The factory is off, so {queue.length === 1 ? "this issue" : "these issues"} won't start.
					</p>
					<CopyCommand command="factory dev" />
				</div>
			)}
			{queue.length === 0 ? null : (
				<ul className="panel asks">
					{queue.map((item) => (
						<li key={`${item.project}#${item.issue}`}>
							<p>{item.title}</p>
							<p className="muted">{projectName(item.project)}</p>
							<p className="row-links">
								<IssueLink of={item} />
							</p>
						</li>
					))}
				</ul>
			)}
			{unread.length === 0 ? null : (
				<p className="muted unread">Nothing from GitHub for {unread.join(", ")}</p>
			)}
		</section>
	);
}

function Count({ of }: { of: number }) {
	return of === 0 ? null : <span className="muted">{of}</span>;
}
