import type { Answer, Sent } from "@mira/contract/api";
import { issueQuery, parseIssue } from "@mira/contract/github";
import { QUESTION_LABEL, TRIGGER_LABELS } from "@mira/core/queue";

export type AnswerTo = (project: string, issue: number, answer: Answer) => Promise<Sent>;

type Options = {
	// Runs `gh api` with these arguments, and resolves with GitHub's JSON answer.
	call: (args: string[]) => Promise<string>;
	// Called once GitHub has something new to say about the project.
	onSent: (project: string) => void;
};

// GitHub does not show it. It tells a comment that arrived from one that did not, when the call itself could not.
const markOf = ({ id }: Answer) => `<!-- mira:answer:${id} -->`;

// Comments on the issue, then changes its labels so that the factory starts it again (ADR-0023). Send the same answer
// again after a failure: it does only what is missing.
export function openAnswers({ call, onSent }: Options): AnswerTo {
	// GitHub may take a moment to list a comment it accepted.
	const posted = new Set<string>();
	let last: Promise<unknown> = Promise.resolve();

	async function send(project: string, issue: number, answer: Answer): Promise<Sent> {
		const path = `repos/${project}/issues/${issue}`;
		const mark = markOf(answer);
		const [owner = "", name = ""] = project.split("/");
		const now = await attempt(async () =>
			parseIssue(
				await call([
					"graphql",
					"--raw-field",
					`query=${issueQuery(issue)}`,
					"--raw-field",
					`owner=${owner}`,
					"--raw-field",
					`name=${name}`,
				]),
			),
		);

		if (now === undefined) {
			return { outcome: "not_sent" };
		}

		const isPosted = posted.has(answer.id) || now.comments.some((body) => body.includes(mark));

		if (!now.isOpen || !now.labels.includes(QUESTION_LABEL)) {
			return { outcome: isPosted ? "sent" : "not_waiting" };
		}

		if (!isPosted) {
			const body = `body=${answer.text}\n\n${mark}`;
			const comment = await attempt(() => call([`${path}/comments`, "--raw-field", body]));

			if (comment === undefined) {
				return { outcome: "unconfirmed" };
			}
		}

		posted.add(answer.id);

		// One call, so the issue never has only some of its new labels.
		const labels = new Set([...now.labels, ...TRIGGER_LABELS]);
		labels.delete(QUESTION_LABEL);

		const fields = [...labels].flatMap((label) => ["--raw-field", `labels[]=${label}`]);
		const changed = await attempt(() => call([`${path}/labels`, "--method", "PUT", ...fields]));

		if (changed === undefined) {
			return { outcome: "only_commented" };
		}

		onSent(project);

		return { outcome: "sent" };
	}

	// One at a time, so the second click finds what the first one did.
	return (project, issue, answer) => {
		const next = last.then(() => send(project, issue, answer));

		last = next.catch(() => undefined);

		return next;
	};
}

// Undefined when it failed, which the caller tells in its own words.
async function attempt<T>(work: () => Promise<T>): Promise<T | undefined> {
	try {
		return await work();
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);

		return undefined;
	}
}
