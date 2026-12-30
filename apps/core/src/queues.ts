import type { Queued, Snapshot } from "@mira/contract/api";
import { parseLabels } from "@mira/contract/github";
import { TRIGGER_LABELS } from "@mira/core/queue";
import type { Call } from "./comments.ts";
import { refusalIn, withFields } from "./github.ts";

export type QueueOf = (project: string, issue: number) => Promise<Queued>;

type Options = {
	call: Call;
	snapshot: () => Snapshot;
	// Called once GitHub has something new to say about the project.
	onQueued: (project: string) => void;
};

// Adds the labels that start a task (ADR-0025). One call that only adds, so other labels stay, and asking again does
// no harm.
export const openQueues =
	({ call, snapshot, onQueued }: Options): QueueOf =>
	async (project, issue) => {
		// The window may be behind. Elsewhere, GitHub would create the labels.
		const isOffered = snapshot().backlogs.some(
			(backlog) =>
				backlog.project === project && backlog.issues.some((one) => one.issue === String(issue)),
		);

		if (!isOffered) {
			return {
				outcome: "not_queued",
				reason: "It is closed, or the factory already started it.",
			};
		}

		try {
			const fields = TRIGGER_LABELS.map((label) => `labels[]=${label}`);
			const path = `repos/${project}/issues/${issue}/labels`;
			const labels = parseLabels(await call([...withFields(path, fields), "--method", "POST"]));

			onQueued(project);

			return TRIGGER_LABELS.every((label) => labels.includes(label))
				? { outcome: "queued" }
				: { outcome: "unconfirmed" };
		} catch (error) {
			console.error(error instanceof Error ? error.message : error);

			const refusal = refusalIn(error);

			// Without a refusal, such as after a timeout, GitHub may have added them.
			return refusal === undefined
				? { outcome: "unconfirmed" }
				: { outcome: "not_queued", reason: `GitHub says: ${refusal}` };
		}
	};
