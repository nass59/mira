import type { Answer, Sent } from "@mira/contract/api";
import { issueQuery, parseIssue } from "@mira/contract/github";
import { QUESTION_LABEL, TRIGGER_LABELS } from "@mira/core/queue";
import { attempt, type Call, openComments } from "./comments.ts";
import { questionAbout } from "./github.ts";

export type AnswerTo = (project: string, issue: number, answer: Answer) => Promise<Sent>;

type Options = {
	call: Call;
	// Called once GitHub has something new to say about the project.
	onSent: (project: string) => void;
};

// Comments on the issue, then changes its labels so that the factory starts it again (ADR-0023). Send the same answer
// again after a failure: it does only what is missing.
export function openAnswers({ call, onSent }: Options): AnswerTo {
	const comments = openComments(call, "answer");

	async function send(project: string, issue: number, answer: Answer): Promise<Sent> {
		const now = await attempt(async () =>
			parseIssue(await call(questionAbout(project, issueQuery(issue)))),
		);

		if (now === undefined) {
			return { outcome: "not_sent" };
		}

		const isPosted = comments.isPosted(answer, now.comments);

		if (!now.isOpen || !now.labels.includes(QUESTION_LABEL)) {
			return { outcome: isPosted ? "sent" : "not_waiting" };
		}

		if (!isPosted && !(await comments.post(project, issue, answer))) {
			return { outcome: "unconfirmed" };
		}

		// One call, so the issue never has only some of its new labels.
		const labels = new Set([...now.labels, ...TRIGGER_LABELS]);
		labels.delete(QUESTION_LABEL);

		const path = `repos/${project}/issues/${issue}/labels`;
		const fields = [...labels].flatMap((label) => ["--raw-field", `labels[]=${label}`]);
		const changed = await attempt(() => call([path, "--method", "PUT", ...fields]));

		if (changed === undefined) {
			return { outcome: "only_commented" };
		}

		onSent(project);

		return { outcome: "sent" };
	}

	return (project, issue, answer) => comments.inTurn(() => send(project, issue, answer));
}
