import type { Lines, QueuedIssue, Snapshot, Try } from "@mira/contract/api";
import type { PullRequest, Repository } from "@mira/contract/github";
import { keyOf, tasksOf } from "./tasks.ts";

// ponytail: the labels turborepo-nextjs starts a task with. Read each project's factory.yaml once one uses others.
export const TRIGGER_LABELS = ["ready-for-agent", "factory"];
// The factory puts it on an issue it asks something about.
export const QUESTION_LABEL = "needs-info";

type Repositories = ReadonlyMap<string, Repository>;

// Adds what GitHub knows to the tries from the logs. A project missing from `repositories` was not read:
// its tries keep what the logs say, without a title.
export function withGitHub(
	tries: Try[],
	repositories: Repositories,
	pullRequests: PullRequest[],
): Pick<Snapshot, "tries" | "queue"> {
	const latest = new Set(tasksOf(tries).map((task) => task.latest));
	const sizes = new Map(
		pullRequests.map(({ work }) => [`${work.project} ${work.pullRequest}`, work.lines]),
	);

	const known = tries.map((aTry) => {
		const repository = repositories.get(aTry.project);
		const state = latest.has(aTry) ? stateNow(aTry, repository) : aTry.state;

		return {
			...aTry,
			state,
			title: repository?.titles.get(aTry.issue) ?? null,
			lines: linesOf(aTry, repository, sizes),
			splitInto: aTry.splitInto.map(({ issue }) => smallerIssue(issue, repository)),
			needsYou: latest.has(aTry) && needsYou({ ...aTry, state }, repository),
		};
	});

	return { tries: known, queue: queueOf(known, repositories) };
}

// The list of yours may still have one that the project's own answer knows is not open any more.
function linesOf(
	{ project, pullRequest }: Try,
	repository: Repository | undefined,
	sizes: ReadonlyMap<string, Lines>,
): Lines | null {
	const isOpen = repository?.openPullRequests.has(pullRequest ?? 0) === true;

	return isOpen ? (sizes.get(`${project} ${pullRequest}`) ?? null) : null;
}

const labelsOf = ({ issue }: Try, repository: Repository | undefined) =>
	repository?.openIssues.find((open) => open.issue === issue)?.labels;

function stateNow(aTry: Try, repository: Repository | undefined): Try["state"] {
	switch (aTry.state) {
		// The factory asks about a split that went wrong, or whose smaller issues were not all done, with a label only.
		case "split":
			return labelsOf(aTry, repository)?.includes(QUESTION_LABEL) === true ? "needs_info" : "split";
		case "ci":
		case "ci_failed":
		case "review":
			return repository === undefined ? aTry.state : pullRequestStateNow(aTry, repository);
		default:
			return aTry.state;
	}
}

// The log knows more about a draft: the factory runs a failed CI again before it asks you.
function pullRequestStateNow(aTry: Try, repository: Repository): Try["state"] {
	if (aTry.state === "review" && isOutdated(aTry, repository)) {
		return repository.isSilent ? "review" : "ci";
	}

	const state = repository.openPullRequests.get(aTry.pullRequest ?? 0) ?? "draft";

	return state === "draft" ? aTry.state : state;
}

// The try pushed a commit, and GitHub's answer is from before it. One made ready after the try ended passed CI since.
function isOutdated({ endedAt, readyAt }: Try, { askedAt }: Repository): boolean {
	const pushedBy = Date.parse(endedAt ?? "");

	return askedAt < pushedBy && !(Date.parse(readyAt ?? "") >= pushedBy);
}

function smallerIssue(issue: string, repository: Repository | undefined): Try["splitInto"][number] {
	const title = repository?.titles.get(issue) ?? null;
	const isOpen = repository?.openIssues.some((open) => open.issue === issue) === true;

	return { issue, title, isClosed: title !== null && !isOpen };
}

function needsYou(aTry: Try, repository: Repository | undefined): boolean {
	const labels = labelsOf(aTry, repository);
	// Without GitHub, the log is the best guess.
	const holds = (fact: boolean) => repository === undefined || fact;

	switch (aTry.state) {
		case "review":
		case "ci_failed":
		case "conflict":
		case "changes_requested":
			return holds(
				aTry.pullRequest !== null && repository?.openPullRequests.has(aTry.pullRequest) === true,
			);
		// The factory sets these two labels; you remove them, or close the issue, once you have acted.
		case "needs_info":
			return holds(labels?.includes(QUESTION_LABEL) === true);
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
function canStartAgain(aTry: Try, repository: Repository | undefined): boolean {
	// Just after the split, GitHub's answer may still have the labels it started with.
	if (aTry.state === "split") {
		return repository !== undefined && repository.askedAt >= Date.parse(aTry.endedAt ?? "");
	}

	return !aTry.needsYou && ["needs_info", "handed_back", "failed", "stopped"].includes(aTry.state);
}

function queueOf(tries: Try[], repositories: Repositories): QueuedIssue[] {
	const taken = new Set(
		tries.filter((aTry) => !canStartAgain(aTry, repositories.get(aTry.project))).map(keyOf),
	);

	return [...repositories].flatMap(([project, { openIssues }]) =>
		openIssues
			.filter(({ labels }) => TRIGGER_LABELS.every((label) => labels.includes(label)))
			.filter(({ issue }) => !taken.has(keyOf({ project, issue })))
			.map(({ issue, title }) => ({ project, issue, title })),
	);
}
