import type {
	Merged,
	MergeMethod,
	MergeOffer,
	PullRequestState,
	TryState,
} from "@mira/contract/api";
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
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { useEffect, useRef, useState } from "react";
import { fetchMergeOffer, sendMerge } from "./core-api.ts";
import { Notice } from "./notice.tsx";
import { isReachable } from "./reachable.ts";
import { useSingleKey } from "./single-keys.tsx";
import { Glyph } from "./state-icon.tsx";
import { useGitHub } from "./use-github.ts";

type Props = {
	core: Handshake | undefined;
	project: string;
	pullRequest: number;
	// The commit whose changes are on screen.
	head: string;
	// Up to that commit.
	commitCount: number;
	isReady: boolean;
	// Why it is not ready, for a button that is off. Null when there is nothing to merge.
	wait: string | null;
};

type Status = "idle" | "merging" | Merged;

const isMerged = (status: Status) => typeof status === "object" && status.outcome === "merged";

// Merges a pull request at the commit you saw (ADR-0023). Give it a key of its own: another one starts afresh.
export function Merge({ core, project, pullRequest, head, commitCount, isReady, wait }: Props) {
	// The changes on screen follow the pull request, so a new commit must not slip into what you merge.
	const [seen, setSeen] = useState(head);
	const [status, setStatus] = useState<Status>("idle");
	const section = useRef<HTMLElement>(null);
	const isDone = isMerged(status);
	const hasNewCommit = head !== seen && status !== "merging" && !isDone;

	// The button goes away. Without a focus, Enter would open GitHub.
	useEffect(() => {
		if (isDone) {
			section.current?.focus();
		}
	}, [isDone]);

	if (!isReady && status === "idle") {
		return wait === null ? null : <CantMerge why={wait} />;
	}

	async function merge(method: MergeMethod) {
		if (core === undefined) {
			return;
		}

		setStatus("merging");

		try {
			setStatus(await sendMerge(core, project, pullRequest, { head: seen, method }));
		} catch (error) {
			console.error(error);
			setStatus({ outcome: "unconfirmed" });
		}
	}

	function acceptCommit() {
		setSeen(head);
		setStatus("idle");
		section.current?.focus();
	}

	return (
		<section ref={section} tabIndex={-1} aria-label="Merge" className="grid min-w-0 flex-1 gap-2.5">
			{isDone ? (
				<p className="rounded-sm bg-ok-wash px-3.5 py-2.5 font-[550] text-ok" role="status">
					PR #{pullRequest} is merged.
				</p>
			) : null}
			{hasNewCommit ? <NewCommit onAccept={acceptCommit} /> : null}
			{isDone || hasNewCommit ? null : (
				<>
					<Problem status={status} />
					<Offer
						core={core}
						project={project}
						pullRequest={pullRequest}
						commitCount={commitCount}
						seen={seen}
						status={status}
						onMerge={merge}
					/>
				</>
			)}
		</section>
	);
}

export const BUTTON =
	"h-9 w-max rounded-full border-0 bg-hover px-4.5 font-semibold inset-ring inset-ring-line hover:bg-panel aria-disabled:text-soft";

// Green, as what is merged is everywhere in Mira.
const GO =
	"inline-flex h-9 w-max items-center gap-2 rounded-full border-0 bg-ok-fill px-4.5 font-semibold text-on-you hover:bg-[color-mix(in_oklab,var(--ok-fill),white_14%)]";

// The button before GitHub says if it can be merged, and when it can't be. It only changes colour, so nothing moves.
export const CantMerge = ({ why }: { why: string | null }) => (
	<div className="flex min-w-0 flex-1 items-center gap-3">
		<button
			type="button"
			className="inline-flex h-9 flex-none items-center gap-2 rounded-full border-0 bg-hover px-4.5 font-semibold text-soft"
			disabled
		>
			<Glyph of="merged" />
			Merge
		</button>
		{why === null ? (
			<span className="sr-only">Checking if it can be merged…</span>
		) : (
			// Two lines are as tall as the button.
			<p className="text-sm leading-4.5 text-soft">{why}</p>
		)}
	</div>
);

const WAITS: Partial<Record<TryState | PullRequestState, string>> = {
	draft: "It is still a draft.",
	ci: "It waits for its checks.",
	ci_failed: "Not all its checks passed.",
	conflict: "It has a conflict to solve first.",
	changes_requested: "A review asked for changes.",
};

export const waitOf = (state: TryState | PullRequestState) => WAITS[state] ?? null;

export const NO_CHECK = "Mira can't check right now if it can be merged.";

const NewCommit = ({ onAccept }: { onAccept: () => void }) => (
	<>
		<Notice isAlert>
			This pull request got a new commit since you opened it. Look at its changes again before you
			merge.
		</Notice>
		<button type="button" className={BUTTON} onClick={onAccept}>
			I looked at the new commit
		</button>
	</>
);

function Problem({ status }: { status: Status }) {
	if (typeof status === "string" || status.outcome === "merged") {
		return null;
	}

	return (
		<Notice isAlert>
			{status.outcome === "not_merged"
				? `Nothing was merged. ${status.reason}`
				: "GitHub did not confirm the merge, so it may be merged. Try again: Mira looks first, so it is never merged twice."}
		</Notice>
	);
}

type OfferProps = Omit<Props, "head" | "isReady" | "wait"> & {
	seen: string;
	status: Status;
	onMerge: (method: MergeMethod) => Promise<void>;
};

function Offer({ core, project, pullRequest, commitCount, seen, status, onMerge }: OfferProps) {
	const { answer: offer, failed } = useGitHub(fetchMergeOffer, core, project, pullRequest);
	const isMerging = status === "merging";

	if (offer === undefined) {
		return <CantMerge why={failed ? NO_CHECK : null} />;
	}

	// A merge on its way keeps its dialog. After one that failed, the reason is already above.
	if (!isMerging && offer.blocker !== null && status === "idle") {
		return <CantMerge why={offer.blocker} />;
	}

	return offer.method === null ? null : (
		<Confirm
			title={`Merge PR #${pullRequest}?`}
			offer={{ ...offer, method: offer.method }}
			commitCount={commitCount}
			seen={seen}
			isMerging={isMerging}
			onMerge={onMerge}
		/>
	);
}

const METHODS: Record<MergeMethod, { label: string; does: string }> = {
	merge: { label: "Create a merge commit", does: "adds all its commits, with a merge commit, to" },
	squash: { label: "Squash and merge", does: "adds its changes as one commit to" },
	rebase: { label: "Rebase and merge", does: "adds its commits one by one to" },
};

type ConfirmProps = {
	title: string;
	offer: MergeOffer & { method: MergeMethod };
	commitCount: number;
	seen: string;
	isMerging: boolean;
	onMerge: (method: MergeMethod) => Promise<void>;
};

function Confirm({ title, offer, commitCount, seen, isMerging, onMerge }: ConfirmProps) {
	const [isOpen, setIsOpen] = useState(false);
	const trigger = useRef<HTMLButtonElement>(null);
	const { label, does } = METHODS[offer.method];
	const { key, hint } = useSingleKey("m");

	// Only asks, as the button does.
	useShortcut(key, () => trigger.current?.click(), {
		layer: trigger,
		when: () => isReachable(trigger.current),
	});

	async function confirm() {
		if (isMerging) {
			return;
		}

		await onMerge(offer.method);
		setIsOpen(false);
	}

	return (
		// Open until GitHub answers, so you never miss what it says.
		<AlertDialog open={isOpen} onOpenChange={(open) => (isMerging ? undefined : setIsOpen(open))}>
			<AlertDialogTrigger
				ref={trigger}
				{...hint}
				className={`${GO} transition-colors duration-200 starting:bg-hover starting:text-soft`}
			>
				<Glyph of="merged" />
				Merge
			</AlertDialogTrigger>
			<AlertDialogBackdrop />
			<AlertDialogContent>
				<AlertDialogTitle>{title}</AlertDialogTitle>
				<AlertDialogDescription>
					This {does} <code>{offer.base}</code>. It has{" "}
					{commitCount === 1 ? "1 commit," : `${commitCount} commits, up to`}{" "}
					<code>{seen.slice(0, 7)}</code>, the one you see in Mira.
				</AlertDialogDescription>
				<div className="flex items-center justify-end gap-2.5">
					<AlertDialogClose className={BUTTON} aria-disabled={isMerging}>
						Cancel
					</AlertDialogClose>
					{/* Not disabled while it merges, which would lose the focus. */}
					<button
						type="button"
						className={GO}
						aria-disabled={isMerging}
						onClick={() => void confirm()}
					>
						<Glyph of="merged" />
						{isMerging ? "Merging…" : label}
					</button>
				</div>
			</AlertDialogContent>
		</AlertDialog>
	);
}
