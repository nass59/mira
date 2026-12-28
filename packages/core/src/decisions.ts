import type { FactoryEvent, Log } from "@mira/contract/factory-log";
import type { Repository } from "@mira/contract/github";
import { opens } from "./tries.ts";

type Decided = Extract<FactoryEvent, { type: "gate.decided" }>;

// Each project of the logs, with the branches whose pull request GitHub may know more about. A merge is final, so
// nothing is left to ask about one the log recorded.
// O(n) in events over all logs, once per poll.
export function branchesToAsk(logs: Log[]): Map<string, string[]> {
	const branches = new Map<string, string[]>();

	for (const { opened, decision } of openersOf(logs).values()) {
		const known = branches.get(opened.project) ?? [];

		branches.set(opened.project, decision === "approved" ? known : [...known, opened.branch]);
	}

	return branches;
}

// Adds the merges and closes only GitHub knows to the logs, as the event the factory writes for them. Without an
// answer from GitHub, the logs stay as they are.
export function withDecisions(logs: Log[], repositories: ReadonlyMap<string, Repository>): Log[] {
	const openers = openersOf(logs);

	return logs.map((log) => {
		const opener = openers.get(log.events.find(opens)?.branch ?? "");

		// As in the factory's logs, a change round has no decision of its own.
		if (opener?.id !== log.id) {
			return log;
		}

		const { project, branch } = opener.opened;
		const answer = repositories.get(project)?.decisions.get(branch);

		if (answer === undefined || answer.decision === opener.decision) {
			return log;
		}

		const decided: Decided = {
			ts: answer.at,
			type: "gate.decided",
			decision: answer.decision,
			pullRequest: { number: answer.number },
		};

		return { ...log, events: [...log.events, decided] };
	});
}

// By branch, the log that opened it, which comes first, and what it says was decided.
function openersOf(logs: Log[]) {
	const openers = new Map<
		string,
		{
			id: string;
			opened: Extract<FactoryEvent, { branch: string }>;
			decision?: Decided["decision"];
		}
	>();

	for (const { id, events } of logs) {
		const opened = events.find(opens);

		if (opened !== undefined && !openers.has(opened.branch)) {
			const decided = events.filter((event) => event.type === "gate.decided").at(-1);

			openers.set(opened.branch, { id, opened, ...(decided && { decision: decided.decision }) });
		}
	}

	return openers;
}
