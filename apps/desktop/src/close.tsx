import type { Closed } from "@mira/contract/api";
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
import { sendClose } from "./core-api.ts";
import { BUTTON } from "./merge.tsx";
import { Notice } from "./notice.tsx";
import { Glyph } from "./state-icon.tsx";

type Props = {
	core: Handshake | undefined;
	project: string;
	pullRequest: number;
	isOpen: boolean;
	// What happens next, in words for the user.
	effect: string;
};

// Red, as what is closed is everywhere in Mira, but only its icon until you point at it.
const TRIGGER =
	"ml-auto inline-flex h-9 w-max items-center gap-2 rounded-full border-0 bg-hover px-4.5 font-semibold inset-ring inset-ring-line hover:bg-bad-wash hover:text-bad";

type Status = "idle" | "closing" | Closed;

const isClosed = (status: Status) => typeof status === "object" && status.outcome === "closed";

// Says no to a pull request, without merging it (ADR-0024). Quieter than Merge, which it goes beside, and without a
// shortcut.
export function Close({ core, project, pullRequest, isOpen, effect }: Props) {
	const [status, setStatus] = useState<Status>("idle");
	const [isAsking, setIsAsking] = useState(false);
	const section = useRef<HTMLElement>(null);
	const isClosing = status === "closing";
	const isDone = isClosed(status);

	// The button goes away. Without a focus, Enter would open GitHub.
	useEffect(() => {
		if (isDone) {
			section.current?.focus();
		}
	}, [isDone]);

	if (!isOpen && status === "idle") {
		return null;
	}

	async function close() {
		if (core === undefined || isClosing) {
			return;
		}

		setStatus("closing");

		try {
			setStatus(await sendClose(core, project, pullRequest));
		} catch (error) {
			console.error(error);
			setStatus({ outcome: "unconfirmed" });
		}

		setIsAsking(false);
	}

	return (
		<section
			ref={section}
			tabIndex={-1}
			aria-label="Close"
			className={`ml-auto grid gap-2.5 ${typeof status === "object" ? "w-full" : ""}`}
		>
			{isDone ? (
				<p className="rounded-sm bg-hover px-3.5 py-2.5 font-[550]" role="status">
					PR #{pullRequest} is closed. Nothing was merged.
				</p>
			) : (
				<>
					<Problem status={status} />
					{/* Open until GitHub answers, so you never miss what it says. */}
					<AlertDialog
						open={isAsking}
						onOpenChange={(open) => (isClosing ? undefined : setIsAsking(open))}
					>
						<AlertDialogTrigger className={TRIGGER}>
							<span className="text-bad">
								<Glyph of="closed" />
							</span>
							Close pull request
						</AlertDialogTrigger>
						<AlertDialogBackdrop />
						<AlertDialogContent>
							<AlertDialogTitle>Close PR #{pullRequest}?</AlertDialogTitle>
							<AlertDialogDescription>Nothing is merged. {effect}</AlertDialogDescription>
							<div className="flex items-center justify-end gap-2.5">
								<AlertDialogClose className={BUTTON} aria-disabled={isClosing}>
									Cancel
								</AlertDialogClose>
								{/* Not disabled while it closes, which would lose the focus. */}
								<button
									type="button"
									className={`${BUTTON} text-bad`}
									aria-disabled={isClosing}
									onClick={() => void close()}
								>
									{isClosing ? "Closing…" : `Close PR #${pullRequest}`}
								</button>
							</div>
						</AlertDialogContent>
					</AlertDialog>
				</>
			)}
		</section>
	);
}

function Problem({ status }: { status: Status }) {
	if (typeof status === "string" || status.outcome === "closed") {
		return null;
	}

	return (
		<Notice isAlert>
			{status.outcome === "not_closed"
				? `Mira did not close it. ${status.reason}`
				: "GitHub did not confirm, so it may be closed. Try again: closing it twice does no harm."}
		</Notice>
	);
}
