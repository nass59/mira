import type { Closed } from "@mira/contract/api";
import { parseClosed } from "@mira/contract/github";
import type { Call } from "./comments.ts";
import { refusalIn, withFields } from "./github.ts";

export type CloseOf = (project: string, pullRequest: number) => Promise<Closed>;

type Options = {
	call: Call;
	// Called once GitHub has something new to say about the project.
	onClosed: (project: string) => void;
};

// Closes a pull request without merging it, and leaves its branch (ADR-0024). GitHub takes a second call for one that
// is already closed as well, so asking again does no harm.
export const openCloses =
	({ call, onClosed }: Options): CloseOf =>
	async (project, pullRequest) => {
		try {
			const path = `repos/${project}/pulls/${pullRequest}`;
			const answer = await call([...withFields(path, ["state=closed"]), "--method", "PATCH"]);

			onClosed(project);

			return parseClosed(answer).isMerged
				? { outcome: "not_closed", reason: "It is already merged." }
				: { outcome: "closed" };
		} catch (error) {
			console.error(error instanceof Error ? error.message : error);

			const refusal = refusalIn(error);

			// Without a refusal, such as after a timeout, GitHub may have closed it.
			return refusal === undefined
				? { outcome: "unconfirmed" }
				: { outcome: "not_closed", reason: `GitHub says: ${refusal}` };
		}
	};
