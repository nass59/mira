import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { About, Checks, GitHubStatus, Previews, Reviews } from "@mira/contract/api";
import {
	ABOUT_QUERY,
	checksQuery,
	type Conflicts,
	descriptionQuery,
	parseAbout,
	parseBlob,
	parseChecks,
	parseDescription,
	parsePreviews,
	parseReadme,
	parseRepository,
	parseReviews,
	parseYours,
	previewsQuery,
	projectQuery,
	type PullRequest,
	type Repository,
	reviewsQuery,
	type Yours,
	YOURS_QUERY,
} from "@mira/contract/github";
import { projectsToShow } from "@mira/core/projects";

export type GitHub = {
	// What is known right now. Asks again in the background when that is old, so a later call has the news.
	// `branches` lists, for each project the factory worked on, the ones whose pull request to look up.
	read(branches: ReadonlyMap<string, string[]>): {
		// Those, and the others you work on.
		projects: string[];
		repositories: Map<string, Repository>;
		// Your open ones, the factory's included.
		pullRequests: PullRequest[];
		status: GitHubStatus;
	};
	// Its last answer about the project is out of date: the next read asks again.
	refresh(project: string): void;
	// Calls `listener` each time GitHub answers, or fails to.
	onAnswer(listener: () => void): void;
};

type Options = {
	// Resolves with GitHub's JSON answer for `owner/repo`.
	ask?: (project: string, branches: string[]) => Promise<string>;
	// Resolves with GitHub's JSON answer for the projects you own and your pull requests.
	askYours?: () => Promise<string>;
	maxAgeMs?: number;
};

type Answer = ReturnType<typeof parseRepository>;

// One question, and what GitHub last said.
type Entry<T> = {
	askedAt: number;
	asking: boolean;
	answer?: T;
	// When Mira asked for that answer.
	answerAskedAt: number;
	// When GitHub last answered, or when Mira first asked.
	silentSince: number;
	hasAnswer: boolean;
	problem: GitHubStatus["problem"];
};

// ponytail: one call per project shown, every 30 seconds. At 1 point each of the 5,000 an hour, about 40 projects fit;
// ask less often about those without tasks once someone has more.
export function openGitHub({
	ask = askWithGh,
	askYours = askYoursWithGh,
	maxAgeMs = 30_000,
}: Options = {}): GitHub {
	const entries = new Map<string, Entry<Answer>>();
	const conflicts: Conflicts = new Map();
	const yours = newEntry<Yours>();
	const listeners = new Set<() => void>();

	function refreshOld<T>(entry: Entry<T>, fetch: () => Promise<T>): void {
		if (!entry.asking && Date.now() - entry.askedAt >= maxAgeMs) {
			void askAgain(entry, fetch);
		}
	}

	async function askAgain<T>(entry: Entry<T>, fetch: () => Promise<T>): Promise<void> {
		entry.asking = true;
		entry.askedAt = Date.now();

		try {
			entry.answer = await fetch();
			entry.answerAskedAt = entry.askedAt;
			answered(entry);
		} catch (error) {
			// Keeps the last answer: old titles beat none.
			if (isUnknownProject(error)) {
				answered(entry);
			} else {
				entry.problem = problemOf(error);
			}
		} finally {
			entry.asking = false;
		}

		for (const listener of listeners) {
			listener();
		}
	}

	function read(branches: ReadonlyMap<string, string[]>) {
		const repositories = new Map<string, Repository>();
		const seen: [string, Entry<Answer>][] = [];

		refreshOld(yours, async () => parseYours(await askYours(), conflicts));

		const { projects: owned, pullRequests } = yours.answer ?? { projects: [], pullRequests: [] };
		const projects = projectsToShow([...branches.keys()], owned, Date.now());

		for (const project of projects) {
			const entry = entries.get(project) ?? newEntry<Answer>();

			entries.set(project, entry);
			seen.push([project, entry]);

			refreshOld(entry, async () =>
				parseRepository(await ask(project, branches.get(project) ?? []), conflicts),
			);

			if (entry.answer !== undefined) {
				repositories.set(project, {
					...entry.answer,
					askedAt: entry.answerAskedAt,
					isSilent: entry.problem !== null,
				});
			}
		}

		return { projects, repositories, pullRequests, status: statusOf(yours, seen) };
	}

	return {
		read,
		refresh(project) {
			const entry = entries.get(project);

			// The list of your pull requests may name one of the project.
			yours.askedAt = Number.NEGATIVE_INFINITY;

			if (entry !== undefined) {
				entry.askedAt = Number.NEGATIVE_INFINITY;
			}
		},
		onAnswer: (listener) => void listeners.add(listener),
	};
}

const newEntry = <T>(): Entry<T> => ({
	askedAt: Number.NEGATIVE_INFINITY,
	answerAskedAt: Number.NEGATIVE_INFINITY,
	asking: false,
	silentSince: Date.now(),
	hasAnswer: false,
	problem: null,
});

function answered(entry: Entry<unknown>): void {
	entry.silentSince = Date.now();
	entry.hasAnswer = true;
	entry.problem = null;
}

// The list of your projects and pull requests counts too: without it, one may be missing.
function statusOf(yours: Entry<unknown>, seen: [string, Entry<unknown>][]): GitHubStatus {
	const oldest = seen
		.map(([, entry]) => entry)
		.reduce((a, b) => (b.silentSince < a.silentSince ? b : a), yours);
	const unanswered = seen.filter(([, entry]) => !entry.hasAnswer).map(([project]) => project);
	const silentSince = new Date(oldest.silentSince).toISOString();

	return {
		answeredAt: yours.hasAnswer && unanswered.length === 0 ? silentSince : null,
		silentSince,
		unanswered,
		problem: oldest.problem,
	};
}

// Safe: the fields stay unknown until checked. A failed command's error carries its exit code and output.
export const failureOf = (error: unknown) =>
	(error ?? {}) as { code?: unknown; stdout?: unknown; stderr?: unknown };

// Why GitHub refused a call, in its own words. Undefined when it did not say, such as after a timeout.
export function refusalIn(error: unknown): string | undefined {
	const { stderr } = failureOf(error);

	return /gh: ([\s\S]*?) \(HTTP 4\d\d\)/.exec(typeof stderr === "string" ? stderr : "")?.[1];
}

// Such as a trial on a made-up project: the snapshot lists it as unread.
function isUnknownProject(error: unknown): boolean {
	const { stdout } = failureOf(error);

	return typeof stdout === "string" && stdout.includes('"NOT_FOUND"');
}

function problemOf(error: unknown): GitHubStatus["problem"] {
	const { code, stderr } = failureOf(error);
	const isRejected = typeof stderr === "string" && stderr.includes("HTTP 401");

	if (code === "ENOENT") {
		return {
			kind: "no_gh",
			text: "Mira can't find the gh command, which it needs to read GitHub.",
			command: "brew install gh",
		};
	}

	if (code === GH_SIGNED_OUT || isRejected) {
		return {
			kind: "signed_out",
			text: "The gh command is signed out of GitHub.",
			command: "gh auth login",
		};
	}

	return {
		kind: "no_answer",
		text: "GitHub does not answer. Check your connection, and what gh says about it.",
		command: "gh auth status",
	};
}

// `gh help exit-codes`
const GH_SIGNED_OUT = 4;

const run = promisify(execFile);

// An app opened from the Dock gets the system's folders only, not the ones Homebrew installs gh in.
const PATH = [process.env["PATH"], "/opt/homebrew/bin", "/usr/local/bin"].filter(Boolean).join(":");

// `gh` is already signed in on this Mac, so Mira holds no token (PRD-0002).
// Two in a row must end before the core's own 30 seconds without a byte.
export async function callGitHub(args: string[], timeout = 14_000): Promise<string> {
	const { stdout } = await run("gh", ["api", ...args], {
		timeout,
		// Node stops at 1 MB, which the diffs of 100 files can pass.
		maxBuffer: 64 * 1024 * 1024,
		env: { ...process.env, GH_PROMPT_DISABLED: "1", PATH },
	});

	return stdout;
}

export const withFields = (path: string, fields: string[]) => [
	path,
	...fields.flatMap((field) => ["--raw-field", field]),
];

// The arguments of `gh api` that ask this about a project.
export function questionAbout(project: string, query: string): string[] {
	const [owner = "", name = ""] = project.split("/");

	return withFields("graphql", [`query=${query}`, `owner=${owner}`, `name=${name}`]);
}

const askAbout = (project: string, query: string) => callGitHub(questionAbout(project, query));

const askWithGh = (project: string, branches: string[]) =>
	askAbout(project, projectQuery(branches));

const askYoursWithGh = () => callGitHub(withFields("graphql", [`query=${YOURS_QUERY}`]));

export type AboutOf = (project: string) => Promise<About>;

export function openAbout(call: (args: string[]) => Promise<string>): AboutOf {
	async function readmeOf(project: string): Promise<About["readme"]> {
		try {
			return parseReadme(await call([`repos/${project}/readme`]));
		} catch (error) {
			const { stderr } = failureOf(error);

			if (typeof stderr === "string" && stderr.includes("HTTP 404")) {
				return null;
			}

			throw error;
		}
	}

	return async (project) => {
		const [answer, readme] = await Promise.all([
			call(questionAbout(project, ABOUT_QUERY)),
			readmeOf(project),
		]);

		return { ...parseAbout(answer), readme };
	};
}

export type FileOf = (project: string, contentId: string) => Promise<string>;

// By the id of its content, so it is never a newer version than the diff on screen.
export const openFile =
	(call: (args: string[]) => Promise<string>): FileOf =>
	async (project, contentId) =>
		Buffer.from(
			parseBlob(await call([`repos/${project}/git/blobs/${contentId}`])),
			"base64",
		).toString("utf8");

export type PreviewsOf = (project: string, pullRequest: number) => Promise<Previews>;

// `ask` resolves with GitHub's JSON answer.
export const openPreviews =
	(
		ask = (project: string, pullRequest: number) => askAbout(project, previewsQuery(pullRequest)),
	): PreviewsOf =>
	async (project, pullRequest) =>
		parsePreviews(await ask(project, pullRequest));

export type ChecksOf = (project: string, pullRequest: number) => Promise<Checks>;

// `call` gives `gh api` its arguments, and resolves with GitHub's JSON answer.
export const openChecks =
	(call: (args: string[]) => Promise<string>): ChecksOf =>
	async (project, pullRequest) =>
		parseChecks(await call(questionAbout(project, checksQuery(pullRequest))));

export type ReviewsOf = (project: string, pullRequest: number) => Promise<Reviews>;

export const openReviews =
	(call: (args: string[]) => Promise<string>): ReviewsOf =>
	async (project, pullRequest) =>
		parseReviews(await call(questionAbout(project, reviewsQuery(pullRequest))));

export type DescriptionOf = (project: string, pullRequest: number) => Promise<string>;

export const openDescription =
	(call: (args: string[]) => Promise<string>): DescriptionOf =>
	async (project, pullRequest) =>
		parseDescription(await call(questionAbout(project, descriptionQuery(pullRequest))));
