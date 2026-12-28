import { ANSWER_LIMIT, type Try } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Textarea } from "@ui-sdk/react/textarea";
import { useRef } from "react";
import { type Draft, useDrafts } from "./answers.tsx";
import { sendAnswer } from "./core-api.ts";
import { Notice } from "./notice.tsx";

type Props = { core: Handshake | undefined; aTry: Try };

const PROBLEMS: Partial<Record<Draft["status"], string>> = {
	not_sent: "GitHub does not answer, so nothing was sent.",
	not_waiting:
		"Nothing was sent: this issue no longer waits for an answer. See on GitHub what changed.",
	unconfirmed:
		"GitHub did not confirm your answer. It may not be on the issue, and the factory may not start. Try again: Mira looks for it first, so it is never posted twice.",
	only_commented:
		"Your answer is on the issue, but GitHub did not confirm its new labels, so the factory may not start. Try again: Mira changes only the labels.",
};

// It may be on GitHub already, so its text must stay the same.
const mayHaveArrived = ({ status }: Draft) =>
	status === "unconfirmed" || status === "only_commented";

// Answers the factory's question on GitHub, then lets it start the issue again (ADR-0023).
export function Answer({ core, aTry }: Props) {
	const { drafts, onDraft } = useDrafts();
	const section = useRef<HTMLElement>(null);
	const { id: tryId, project, issue } = aTry;
	const draft = drafts.get(tryId);
	const status = draft?.status ?? "writing";
	const text = draft?.text ?? "";
	const isSending = status === "sending";
	const isLocked = isSending || (draft !== undefined && mayHaveArrived(draft));
	const problem = PROBLEMS[status];

	if (status !== "sent" && (aTry.state !== "needs_info" || !aTry.needsYou)) {
		return null;
	}

	async function send() {
		if (core === undefined || draft === undefined || isSending || text.trim() === "") {
			return;
		}

		onDraft(tryId, { ...draft, status: "sending" });

		const next = await outcomeOf(core, draft);

		// The button goes away. Without a focus, Enter would open GitHub.
		if (next === "sent" && section.current?.contains(document.activeElement) === true) {
			section.current.focus();
		}

		onDraft(tryId, { ...draft, status: next });
	}

	async function outcomeOf(to: Handshake, { id, status: before }: Draft): Promise<Draft["status"]> {
		try {
			const { outcome } = await sendAnswer(to, project, issue, { id, text });

			// Nothing new was sent, but the time before may have.
			return outcome === "not_sent" && isLocked ? before : outcome;
		} catch (error) {
			console.error(error);

			return "unconfirmed";
		}
	}

	return (
		<section ref={section} tabIndex={-1} aria-label="Answer">
			{status === "sent" ? (
				<p className="rounded-sm bg-ok-wash px-3.5 py-2.5 font-[550] text-ok" role="status">
					Answer sent. The factory can start issue #{issue} again.
				</p>
			) : (
				<form
					className="grid gap-2.5"
					onSubmit={(event) => {
						event.preventDefault();
						void send();
					}}
				>
					<Field>
						<FieldLabel>Your answer</FieldLabel>
						<Textarea
							autoResize
							className="max-h-80"
							maxLength={ANSWER_LIMIT}
							readOnly={isLocked}
							value={text}
							onValueChange={(next) =>
								onDraft(tryId, {
									id: draft?.id ?? crypto.randomUUID(),
									text: next,
									status: "writing",
								})
							}
						/>
						<FieldDescription>
							Posts a comment on issue #{issue} in your name, then changes its labels so that the
							factory starts it again.
						</FieldDescription>
					</Field>
					{problem === undefined ? null : <Notice isAlert>{problem}</Notice>}
					<button
						type="submit"
						className="w-max rounded-full bg-hover px-4.5 py-2 font-semibold inset-ring inset-ring-line enabled:hover:bg-panel disabled:text-soft aria-disabled:text-soft"
						// Not disabled while it sends, which would lose the focus.
						aria-disabled={isSending}
						disabled={core === undefined || text.trim() === ""}
					>
						{labelOf(status, problem !== undefined)}
					</button>
				</form>
			)}
		</section>
	);
}

function labelOf(status: Draft["status"], hasFailed: boolean): string {
	if (status === "sending") {
		return "Sending your answer…";
	}

	return hasFailed ? "Try to send again" : "Send answer and restart";
}
