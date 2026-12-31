import type { Try } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { useDrafts } from "./answers.tsx";
import { SUMMARY } from "./changes.tsx";
import { sendRevision } from "./core-api.ts";
import { SendText } from "./send-text.tsx";
import { useSingleKey } from "./single-keys.tsx";

type Props = { core: Handshake | undefined; aTry: Try };

const PROBLEMS = {
	not_sent: "GitHub does not answer, so nothing was sent.",
	not_waiting:
		"Nothing was sent: this pull request is closed, or the factory did not open it. See on GitHub what changed.",
	unconfirmed:
		"GitHub did not confirm your comment. It may not be on the pull request, and the factory may not start. Try again: Mira looks for it first, so it is never posted twice.",
};

// Where its draft is kept. Null when you can't ask: a question has its own text box.
export const requestKeyOf = ({ id, pullRequest, state, needsYou }: Try) =>
	pullRequest === null || !needsYou || state === "needs_info" ? null : `${id}/changes`;

// Asks the factory for a change round on its pull request (ADR-0023).
export function AskForChanges({ core, aTry }: Props) {
	const { drafts } = useDrafts();
	const { hint } = useSingleKey("c");
	const { id, project, pullRequest } = aTry;
	const draftKey = requestKeyOf(aTry);

	if (pullRequest === null || draftKey === null) {
		return null;
	}

	return (
		// Open when you come back to what you wrote.
		<details key={id} open={drafts.has(draftKey)}>
			<summary className={SUMMARY} {...hint}>
				<h2 className="font-semibold">Ask for changes</h2>
			</summary>
			<div className="px-2 pt-1.75">
				<SendText
					core={core}
					draftKey={draftKey}
					name="Ask for changes"
					shortcut="c"
					label="What to change"
					description={`Comments /factory revise on PR #${pullRequest} in your name, with your text. The factory makes 2 change rounds at most on one pull request, then hands it back to you. To write about a line, choose its number in the changes.`}
					button="Ask for changes"
					sending="Asking for changes…"
					sent={`Changes asked for. The factory can start a change round on PR #${pullRequest}.`}
					problems={PROBLEMS}
					onSend={(to, request) => sendRevision(to, project, pullRequest, request)}
				/>
			</div>
		</details>
	);
}
