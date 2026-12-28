import type { QueuedIssue, Snapshot, Try } from "@mira/contract/api";
import type { Repository } from "@mira/contract/github";
import { keyOf, tasksOf } from "./tasks.ts";

// ponytail: the labels turborepo-nextjs starts a task with. Read each project's factory.yaml once one uses others.
const TRIGGER_LABELS = ["ready-for-agent", "factory"];

type Repositories = ReadonlyMap<string, Repository>;

// Adds what GitHub knows to the tries from the logs. A project missing from `repositories` was not read:
// its tries keep what the logs say, without a title.
export function withGitHub(
	tries: Try[],
	repositories: Repositories,
): Pick<Snapshot, "tries" | "queue"> {
	const latest = new Set(tasksOf(tries).map((task) => task.latest));

	const known = tries.map((aTry) => {
		const repository = repositories.get(aTry.project);

		return {
			...aTry,
			title: repository?.titles.get(aTry.issue) ?? null,
			needsYou: latest.has(aTry) && needsYou(aTry, repository),
		};
	});

	return { tries: known, queue: queueOf(known, repositories) };
}

function needsYou(aTry: Try, repository: Repository | undefined): boolean {
	const labels = repository?.openIssues.find(({ issue }) => issue === aTry.issue)?.labels;
	// Without GitHub, the log is the best guess.
	const holds = (fact: boolean) => repository === undefined || fact;

	switch (aTry.state) {
		case "review":
		case "ci_failed":
			return holds(
				aTry.pullRequest !== null && repository?.openPullRequests.has(aTry.pullRequest) === true,
			);
		// The factory sets these two labels; you remove them, or close the issue, once you have acted.
		case "needs_info":
			return holds(labels?.includes("needs-info") === true);
		case "handed_back":
			return holds(labels?.includes("ready-for-human") === true);
		case "failed":
		// The factory hands this one back, with a label, but only when it next starts.
		case "interrupted":
			return holds(labels !== undefined);
		default:
			return false;
	}
}

// The factory starts an issue again after these, once it carries the labels.
const canStartAgain = ({ state, needsYou: waits }: Try) =>
	!waits && ["needs_info", "handed_back", "failed", "stopped"].includes(state);

function queueOf(tries: Try[], repositories: Repositories): QueuedIssue[] {
	const taken = new Set(tries.filter((aTry) => !canStartAgain(aTry)).map(keyOf));

	return [...repositories].flatMap(([project, { openIssues }]) =>
		openIssues
			.filter(({ labels }) => TRIGGER_LABELS.every((label) => labels.includes(label)))
			.filter(({ issue }) => !taken.has(keyOf({ project, issue })))
			.map(({ issue, title }) => ({ project, issue, title })),
	);
}
