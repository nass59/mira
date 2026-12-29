import type { Answer, Sent } from "@mira/contract/api";
import { parseRevisable, revisableQuery } from "@mira/contract/github";
import type { AnswerTo } from "./answers.ts";
import { attempt, type Call, openComments } from "./comments.ts";
import { questionAbout } from "./github.ts";

// Asks the factory for changes on a pull request it opened (ADR-0023). Each comment starts a change round, so the same
// request sent again posts nothing new.
export function openRevisions(call: Call): AnswerTo {
	const comments = openComments(call, "revise");

	async function send(project: string, pullRequest: number, request: Answer): Promise<Sent> {
		const now = await attempt(async () =>
			parseRevisable(await call(questionAbout(project, revisableQuery(pullRequest)))),
		);

		if (now === undefined) {
			return { outcome: "not_sent" };
		}

		if (comments.isPosted(request, now.comments)) {
			return { outcome: "sent" };
		}

		if (!now.isRevisable) {
			return { outcome: "not_waiting" };
		}

		// The factory reads only a comment that starts with this.
		const text = `/factory revise ${request.text}`;
		const isPosted = await comments.post(project, pullRequest, { id: request.id, text });

		return { outcome: isPosted ? "sent" : "unconfirmed" };
	}

	return (project, pullRequest, request) =>
		comments.inTurn(() => send(project, pullRequest, request));
}
