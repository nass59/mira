import type { QueuedIssue, Snapshot, Task } from "@mira/contract/api";
import type { Repository } from "@mira/contract/github";

// ponytail: the labels turborepo-nextjs starts a task with. Read each project's factory.yaml once one uses others.
const TRIGGER_LABELS = ["ready-for-agent", "factory"];

type Repositories = ReadonlyMap<string, Repository>;

// Adds what GitHub knows to the tasks from the logs. A project missing from `repositories` was not read:
// its tasks keep what the logs say, without a title.
export function withGitHub(
	tasks: Task[],
	repositories: Repositories,
): Pick<Snapshot, "tasks" | "queue"> {
	// A new try of an issue replaces what the one before waited for. Tasks come oldest first.
	const latest = new Map(tasks.map((task) => [keyOf(task.project, task.issue), task.id]));

	const known = tasks.map((task) => {
		const repository = repositories.get(task.project);

		return {
			...task,
			title: repository?.titles.get(task.issue) ?? null,
			needsYou:
				latest.get(keyOf(task.project, task.issue)) === task.id && needsYou(task, repository),
		};
	});

	return { tasks: known, queue: queueOf(known, repositories) };
}

const keyOf = (project: string, issue: string) => `${project}#${issue}`;

function needsYou(task: Task, repository: Repository | undefined): boolean {
	const labels = repository?.openIssues.find(({ issue }) => issue === task.issue)?.labels;
	// Without GitHub, the log is the best guess.
	const holds = (fact: boolean) => repository === undefined || fact;

	switch (task.state) {
		case "review":
		case "ci_failed":
			return holds(
				task.pullRequest !== null && repository?.openPullRequests.has(task.pullRequest) === true,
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
const canStartAgain = ({ state, needsYou: waits }: Task) =>
	!waits && ["needs_info", "handed_back", "failed", "stopped"].includes(state);

function queueOf(tasks: Task[], repositories: Repositories): QueuedIssue[] {
	const taken = new Set(
		tasks.filter((task) => !canStartAgain(task)).map(({ project, issue }) => keyOf(project, issue)),
	);

	return [...repositories].flatMap(([project, { openIssues }]) =>
		openIssues
			.filter(({ labels }) => TRIGGER_LABELS.every((label) => labels.includes(label)))
			.filter(({ issue }) => !taken.has(keyOf(project, issue)))
			.map(({ issue, title }) => ({ project, issue, title })),
	);
}
