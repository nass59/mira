import type { Try } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { useDrafts } from "./answers.tsx";
import { sendAnswer } from "./core-api.ts";
import { SendText } from "./send-text.tsx";

type Props = { core: Handshake | undefined; aTry: Try };

const PROBLEMS = {
	not_sent: "GitHub does not answer, so nothing was sent.",
	not_waiting:
		"Nothing was sent: this issue no longer waits for an answer. See on GitHub what changed.",
	unconfirmed:
		"GitHub did not confirm your answer. It may not be on the issue, and the factory may not start. Try again: Mira looks for it first, so it is never posted twice.",
	only_commented:
		"Your answer is on the issue, but GitHub did not confirm its new labels, so the factory may not start. Try again: Mira changes only the labels.",
};

// Answers the factory's question on GitHub, then lets it start the issue again (ADR-0023).
export function Answer({ core, aTry }: Props) {
	const { drafts } = useDrafts();
	const { id, project, issue } = aTry;
	const isSent = drafts.get(id)?.status === "sent";

	if (!isSent && (aTry.state !== "needs_info" || !aTry.needsYou)) {
		return null;
	}

	return (
		<SendText
			core={core}
			draftKey={id}
			name="Answer"
			shortcut="a"
			label="Your answer"
			description={`Posts a comment on issue #${issue} in your name, then changes its labels so that the factory starts it again.`}
			button="Send answer and restart"
			sending="Sending your answer…"
			sent={`Answer sent. The factory can start issue #${issue} again.`}
			problems={PROBLEMS}
			onSend={(to, answer) => sendAnswer(to, project, issue, answer)}
		/>
	);
}
