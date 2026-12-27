import type { QueuedIssue, Task } from "@mira/contract/api";
import { CopyCommand } from "./copy-command.tsx";
import { duration, projectName } from "./format.ts";
import { TaskButton } from "./task-button.tsx";
import { IssueLink, PullRequestLink } from "./github-links.tsx";
import { ASKS, waitsSince } from "./task-view.ts";

// The states that ask you to act on the pull request.
const HAS_PULL_REQUEST: ReadonlySet<Task["state"]> = new Set(["review", "ci_failed"]);

type WaitingProps = { tasks: Task[]; now: number; onOpen: (id: string) => void };

// The one that waited longest comes first.
export function WaitingForYou({ tasks, now, onOpen }: WaitingProps) {
	const waiting = tasks
		.filter((task) => task.needsYou)
		.sort((a, b) => waitsSince(a) - waitsSince(b));

	return (
		<section aria-labelledby="waiting">
			<h2 id="waiting">
				Waiting for you <Count of={waiting.length} />
			</h2>
			{waiting.length === 0 ? (
				<p className="panel empty">Nothing needs you.</p>
			) : (
				<ul className="panel asks">
					{waiting.map((task) => (
						<li key={task.id} data-tone="you">
							<strong>{ASKS[task.state]}</strong>
							<TaskButton task={task} onOpen={onOpen} />
							<p className="muted">
								{projectName(task.project)}, for {duration(now - waitsSince(task))}
							</p>
							{task.state === "interrupted" ? <CopyCommand command="factory dev" /> : null}
							<p className="row-links">
								{HAS_PULL_REQUEST.has(task.state) ? <PullRequestLink task={task} /> : null}
								<IssueLink task={task} />
							</p>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}

type UpNextProps = {
	queue: QueuedIssue[];
	// Projects GitHub gave nothing for, and whether that is all of them.
	unread: string[];
	allUnread: boolean;
};

export function UpNext({ queue, unread, allUnread }: UpNextProps) {
	return (
		<section aria-labelledby="next">
			<h2 id="next">
				Up next <Count of={queue.length} />
			</h2>
			{queue.length === 0 && !allUnread ? (
				<p className="panel empty">No labelled issue is waiting to start.</p>
			) : null}
			{queue.length === 0 ? null : (
				<ul className="panel asks">
					{queue.map((item) => (
						<li key={`${item.project}#${item.issue}`}>
							<p>{item.title}</p>
							<p className="muted">{projectName(item.project)}</p>
							<p className="row-links">
								<IssueLink task={item} />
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
