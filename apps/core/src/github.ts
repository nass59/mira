import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { GitHubStatus } from "@mira/contract/api";
import {
	type OwnedProject,
	parseProjects,
	parseRepository,
	projectQuery,
	PROJECTS_QUERY,
	type Repository,
} from "@mira/contract/github";
import { projectsToShow } from "@mira/core/projects";

export type GitHub = {
	// What is known right now. Asks again in the background when that is old, so a later call has the news.
	// `branches` lists, for each project the factory worked on, the ones whose pull request to look up.
	read(branches: ReadonlyMap<string, string[]>): {
		// Those, and the others you work on.
		projects: string[];
		repositories: Map<string, Repository>;
		status: GitHubStatus;
	};
};

type Options = {
	// Resolves with GitHub's JSON answer for `owner/repo`.
	ask?: (project: string, branches: string[]) => Promise<string>;
	// Resolves with GitHub's JSON answer for the projects you own.
	askProjects?: () => Promise<string>;
	maxAgeMs?: number;
};

// One question, and what GitHub last said.
type Entry<T> = {
	askedAt: number;
	asking: boolean;
	answer?: T;
	// When GitHub last answered, or when Mira first asked.
	silentSince: number;
	hasAnswer: boolean;
	problem: GitHubStatus["problem"];
};

// ponytail: one call per project shown, every 30 seconds. At 1 point each of the 5,000 an hour, about 40 projects fit;
// ask less often about those without tasks once someone has more.
export function openGitHub({
	ask = askWithGh,
	askProjects = askProjectsWithGh,
	maxAgeMs = 30_000,
}: Options = {}): GitHub {
	const entries = new Map<string, Entry<Repository>>();
	const owned = newEntry<OwnedProject[]>();

	function refreshOld<T>(entry: Entry<T>, fetch: () => Promise<T>): void {
		if (!entry.asking && Date.now() - entry.askedAt >= maxAgeMs) {
			void refresh(entry, fetch);
		}
	}

	async function refresh<T>(entry: Entry<T>, fetch: () => Promise<T>): Promise<void> {
		entry.asking = true;
		entry.askedAt = Date.now();

		try {
			entry.answer = await fetch();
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
	}

	function read(branches: ReadonlyMap<string, string[]>) {
		const repositories = new Map<string, Repository>();
		const seen: [string, Entry<Repository>][] = [];

		refreshOld(owned, async () => parseProjects(await askProjects()));

		const projects = projectsToShow([...branches.keys()], owned.answer ?? [], Date.now());

		for (const project of projects) {
			const entry = entries.get(project) ?? newEntry<Repository>();

			entries.set(project, entry);
			seen.push([project, entry]);

			refreshOld(entry, async () =>
				parseRepository(await ask(project, branches.get(project) ?? [])),
			);

			if (entry.answer !== undefined) {
				repositories.set(project, entry.answer);
			}
		}

		return { projects, repositories, status: statusOf(owned, seen) };
	}

	return { read };
}

const newEntry = <T>(): Entry<T> => ({
	askedAt: Number.NEGATIVE_INFINITY,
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

// The list of your projects counts too: without it, one may be missing.
function statusOf(owned: Entry<unknown>, seen: [string, Entry<unknown>][]): GitHubStatus {
	const oldest = seen
		.map(([, entry]) => entry)
		.reduce((a, b) => (b.silentSince < a.silentSince ? b : a), owned);
	const unanswered = seen.filter(([, entry]) => !entry.hasAnswer).map(([project]) => project);
	const silentSince = new Date(oldest.silentSince).toISOString();

	return {
		answeredAt: owned.hasAnswer && unanswered.length === 0 ? silentSince : null,
		silentSince,
		unanswered,
		problem: oldest.problem,
	};
}

// Safe: the fields stay unknown until checked. A failed command's error carries its exit code and output.
const failureOf = (error: unknown) =>
	(error ?? {}) as { code?: unknown; stdout?: unknown; stderr?: unknown };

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
			text: "Mira can't find the gh command, which it needs to read GitHub.",
			command: "brew install gh",
		};
	}

	if (code === GH_SIGNED_OUT || isRejected) {
		return { text: "The gh command is signed out of GitHub.", command: "gh auth login" };
	}

	return {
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
async function queryWithGh(fields: string[]): Promise<string> {
	const args = ["api", "graphql", ...fields.flatMap((field) => ["--raw-field", field])];
	const { stdout } = await run("gh", args, {
		timeout: 15_000,
		env: { ...process.env, GH_PROMPT_DISABLED: "1", PATH },
	});

	return stdout;
}

function askWithGh(project: string, branches: string[]): Promise<string> {
	const [owner = "", name = ""] = project.split("/");

	return queryWithGh([`query=${projectQuery(branches)}`, `owner=${owner}`, `name=${name}`]);
}

const askProjectsWithGh = () => queryWithGh([`query=${PROJECTS_QUERY}`]);
