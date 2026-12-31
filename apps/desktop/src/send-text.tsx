import { type Answer, ANSWER_LIMIT, type Sent } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { Textarea } from "@ui-sdk/react/textarea";
import { type ReactNode, useRef } from "react";
import { type Draft, useDrafts } from "./answers.tsx";
import { Notice } from "./notice.tsx";
import { isReachable } from "./reachable.ts";
import { useSingleKey } from "./single-keys.tsx";

type Props = {
	core: Handshake | undefined;
	// Where its draft is kept.
	draftKey: string;
	name: string;
	// Puts you in the text box.
	shortcut: string;
	label: string;
	// What the button does on GitHub.
	description: ReactNode;
	// Names the action.
	button: string;
	sending: string;
	sent: ReactNode;
	problems: Partial<Record<Draft["status"], string>>;
	onSend: (core: Handshake, written: Answer) => Promise<Sent>;
};

// It may be on GitHub already, so its text must stay the same.
const mayHaveArrived = ({ status }: Draft) =>
	status === "unconfirmed" || status === "only_commented";

// A text box whose button sends what you wrote to GitHub, once (ADR-0023).
export function SendText({ core, draftKey, onSend, problems, ...words }: Props) {
	const { drafts, onDraft } = useDrafts();
	const { key, hint } = useSingleKey(words.shortcut);
	const section = useRef<HTMLElement>(null);
	const box = useRef<HTMLTextAreaElement>(null);
	const draft = drafts.get(draftKey);
	const status = draft?.status ?? "writing";
	const text = draft?.text ?? "";
	const isSending = status === "sending";
	const isLocked = isSending || (draft !== undefined && mayHaveArrived(draft));
	const problem = problems[status];

	// It may be folded.
	const fold = () => section.current?.closest("details") ?? null;

	useShortcut(
		key,
		() => {
			fold()?.setAttribute("open", "");
			box.current?.focus();
		},
		{ layer: section, when: () => box.current !== null && isReachable(fold() ?? box.current) },
	);

	async function send() {
		if (core === undefined || draft === undefined || isSending || text.trim() === "") {
			return;
		}

		onDraft(draftKey, { ...draft, status: "sending" });

		const next = await outcomeOf(core, draft);

		// The button goes away. Without a focus, Enter would open GitHub.
		if (next === "sent" && section.current?.contains(document.activeElement) === true) {
			section.current.focus();
		}

		onDraft(draftKey, { ...draft, status: next });
	}

	async function outcomeOf(to: Handshake, { id, status: before }: Draft): Promise<Draft["status"]> {
		try {
			const { outcome } = await onSend(to, { id, text });

			// Nothing new was sent, but the time before may have.
			return outcome === "not_sent" && isLocked ? before : outcome;
		} catch (error) {
			console.error(error);

			return "unconfirmed";
		}
	}

	return (
		<section ref={section} tabIndex={-1} aria-label={words.name}>
			{status === "sent" ? (
				<p className="rounded-sm bg-ok-wash px-3.5 py-2.5 font-[550] text-ok" role="status">
					{words.sent}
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
						<FieldLabel>{words.label}</FieldLabel>
						<Textarea
							ref={box}
							aria-keyshortcuts={hint["aria-keyshortcuts"]}
							autoResize
							className="max-h-80"
							maxLength={ANSWER_LIMIT}
							readOnly={isLocked}
							value={text}
							onValueChange={(next) =>
								onDraft(draftKey, {
									id: draft?.id ?? crypto.randomUUID(),
									text: next,
									status: "writing",
								})
							}
						/>
						<FieldDescription>{words.description}</FieldDescription>
					</Field>
					{problem === undefined ? null : <Notice isAlert>{problem}</Notice>}
					{/* The text box drops the rest of a long paste without a word. */}
					{text.length < ANSWER_LIMIT ? null : (
						<Notice isAlert>
							This is as long as GitHub takes, so the end of what you pasted may be missing.
						</Notice>
					)}
					<button
						type="submit"
						className="w-max rounded-full bg-hover px-4.5 py-2 font-semibold inset-ring inset-ring-line enabled:hover:bg-panel disabled:text-soft aria-disabled:text-soft"
						// Not disabled while it sends, which would lose the focus.
						aria-disabled={isSending}
						disabled={core === undefined || text.trim() === ""}
					>
						{labelOf(status, problem !== undefined, words)}
					</button>
				</form>
			)}
		</section>
	);
}

function labelOf(
	status: Draft["status"],
	hasFailed: boolean,
	{ button, sending }: Pick<Props, "button" | "sending">,
): string {
	if (status === "sending") {
		return sending;
	}

	return hasFailed ? "Try to send again" : button;
}
