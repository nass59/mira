import type { Backlog, Queued, Snapshot } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import {
	AlertDialog,
	AlertDialogBackdrop,
	AlertDialogClose,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";
import { useEffect, useRef, useState } from "react";
import { SUMMARY } from "./changes.tsx";
import { sendToQueue } from "./core-api.ts";
import { PullRequestLink } from "./github-links.tsx";
import { BUTTON } from "./merge.tsx";
import { Notice } from "./notice.tsx";

type Props = {
	core: Handshake | undefined;
	project: string;
	snapshot: Pick<Snapshot, "backlogs" | "queue" | "factoryOn">;
};

type Issue = Backlog["issues"][number];

// A long backlog would push the README out of sight.
const SHOWN = 5;

// The issues you may send to the factory (ADR-0025). Nothing in a project it never worked on.
export function OpenIssues({ core, project, snapshot }: Props) {
	const backlog = snapshot.backlogs.find((one) => one.project === project);

	if (backlog === undefined) {
		return null;
	}

	const { issues, isCut } = backlog;
	const queued = new Set(
		snapshot.queue.filter((one) => one.project === project).map(({ issue }) => issue),
	);
	const rowOf = (issue: Issue) => (
		<IssueRow
			key={issue.issue}
			core={core}
			project={project}
			issue={issue}
			isInQueue={queued.has(issue.issue)}
			factoryOn={snapshot.factoryOn}
		/>
	);

	return (
		<section aria-label="Open issues" className="grid grid-cols-1 gap-2">
			<h2>Open issues</h2>
			<p className="text-soft">
				{issues.length === 0
					? "None that the factory never started."
					: "The factory never started these."}
			</p>
			<ul className="grid grid-cols-1 gap-2.5">{issues.slice(0, SHOWN).map(rowOf)}</ul>
			{issues.length > SHOWN ? (
				<details>
					<summary className={SUMMARY}>{issues.length - SHOWN} more</summary>
					<ul className="grid grid-cols-1 gap-2.5 pt-2.5">{issues.slice(SHOWN).map(rowOf)}</ul>
				</details>
			) : null}
			{isCut ? (
				<p className="text-soft">
					Mira reads only the newest open issues.{" "}
					<a href={`https://github.com/${project}/issues`} rel="noreferrer">
						See all on GitHub
					</a>
				</p>
			) : null}
		</section>
	);
}

type RowProps = {
	core: Handshake | undefined;
	project: string;
	issue: Issue;
	isInQueue: boolean;
	factoryOn: boolean;
};

type Status = "idle" | "sending" | Queued;

function IssueRow({ core, project, issue: found, isInQueue, factoryOn }: RowProps) {
	const { issue, title, author, pullRequest } = found;
	const [status, setStatus] = useState<Status>("idle");
	const [isAsking, setIsAsking] = useState(false);
	const said = useRef<HTMLParagraphElement>(null);
	const isSending = status === "sending";
	const isSent = typeof status === "object" && status.outcome === "queued";

	// The button goes away, and the focus with it.
	useEffect(() => {
		if (isSent) {
			said.current?.focus();
		}
	}, [isSent]);

	async function send() {
		if (core === undefined || isSending) {
			return;
		}

		setStatus("sending");

		try {
			setStatus(await sendToQueue(core, project, issue));
		} catch (error) {
			console.error(error);
			setStatus({ outcome: "unconfirmed" });
		}

		setIsAsking(false);
	}

	return (
		<li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5">
			<div>
				<a
					href={`https://github.com/${project}/issues/${issue}`}
					rel="noreferrer"
					className="wrap-anywhere"
				>
					{title}
				</a>
				<p className="flex flex-wrap gap-x-3 text-sm text-soft">
					<span>#{issue}</span> {author === null ? null : <span>by {author}</span>}{" "}
					{pullRequest === null ? null : (
						<span>
							Already has <PullRequestLink of={{ project, pullRequest }} />
						</span>
					)}
				</p>
			</div>
			{isInQueue || isSent ? (
				<p ref={said} tabIndex={-1} role="status" className="text-soft">
					In Up next
				</p>
			) : (
				<>
					{/* Open until GitHub answers, so you never miss what it says. */}
					<AlertDialog
						open={isAsking}
						onOpenChange={(open) => (isSending ? undefined : setIsAsking(open))}
					>
						<AlertDialogTrigger className={BUTTON} aria-label={`Send to the factory: ${title}`}>
							Send to the factory
						</AlertDialogTrigger>
						<AlertDialogBackdrop />
						<AlertDialogContent>
							<AlertDialogTitle>Send issue #{issue} to the factory?</AlertDialogTitle>
							<AlertDialogDescription>
								<span className="block font-semibold wrap-anywhere" dir="auto">
									{title}
								</span>
								<span className="block">
									Mira adds the labels ready-for-agent and factory on GitHub.{" "}
									{factoryOn
										? "The factory then starts it when it has room, which costs money."
										: "The factory is off, so it starts only once you turn it on. That costs money."}
								</span>
								{author === null ? null : (
									<span className="mt-2 block text-warn">
										{author} wrote it, not you, and an agent will follow its text. Read it first.
									</span>
								)}
								{pullRequest === null ? null : (
									<span className="mt-2 block text-warn">
										It already has PR #{pullRequest}. The factory doesn't check, so it could do the
										same work twice.
									</span>
								)}
							</AlertDialogDescription>
							<div className="flex items-center justify-end gap-2.5">
								<AlertDialogClose className={BUTTON} aria-disabled={isSending}>
									Cancel
								</AlertDialogClose>
								{/* Not disabled while it sends, which would lose the focus. */}
								<button
									type="button"
									className={BUTTON}
									aria-disabled={isSending}
									onClick={() => void send()}
								>
									{isSending ? "Sending…" : `Send issue #${issue}`}
								</button>
							</div>
						</AlertDialogContent>
					</AlertDialog>
					<Problem status={status} />
				</>
			)}
		</li>
	);
}

function Problem({ status }: { status: Status }) {
	if (typeof status === "string" || status.outcome === "queued") {
		return null;
	}

	return (
		<div className="col-span-full">
			<Notice isAlert>
				{status.outcome === "not_queued"
					? `Mira did not send it. ${status.reason}`
					: "GitHub did not confirm, so it may be sent. Try again: sending it twice does no harm."}
			</Notice>
		</div>
	);
}
