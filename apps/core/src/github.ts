import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { GitHubStatus } from "@mira/contract/api";
import { parseRepository, projectQuery, type Repository } from "@mira/contract/github";

export type GitHub = {
	// What is known right now. Asks again in the background when that is old, so a later call has the news.
	// `branches` lists, for each project to read, the ones whose pull request to look up.
	read(branches: ReadonlyMap<string, string[]>): {
		repositories: Map<string, Repository>;
		status: GitHubStatus;
	};
};

type Options = {
	// Resolves with GitHub's JSON answer for `owner/repo`.
	ask?: (project: string, branches: string[]) => Promise<string>;
	maxAgeMs?: number;
};

type Entry = {
	askedAt: number;
	asking: boolean;
	repository?: Repository;
	// When GitHub last answered, or when the project was first seen.
	silentSince: number;
	hasAnswer: boolean;
	problem: GitHubStatus["problem"];
};

export function openGitHub({ ask = askWithGh, maxAgeMs = 30_000 }: Options = {}): GitHub {
	const entries = new Map<string, Entry>();

	async function refresh(project: string, branches: string[], entry: Entry): Promise<void> {
		entry.asking = true;
		entry.askedAt = Date.now();

		try {
			entry.repository = parseRepository(await ask(project, branches));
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
		const seen: [string, Entry][] = [];

		for (const [project, asked] of branches) {
			const entry = entries.get(project) ?? newEntry();

			entries.set(project, entry);
			seen.push([project, entry]);

			if (!entry.asking && Date.now() - entry.askedAt >= maxAgeMs) {
				void refresh(project, asked, entry);
			}

			if (entry.repository !== undefined) {
				repositories.set(project, entry.repository);
			}
		}

		return { repositories, status: statusOf(seen) };
	}

	return { read };
}

const newEntry = (): Entry => ({
	askedAt: Number.NEGATIVE_INFINITY,
	asking: false,
	silentSince: Date.now(),
	hasAnswer: false,
	problem: null,
});

function answered(entry: Entry): void {
	entry.silentSince = Date.now();
	entry.hasAnswer = true;
	entry.problem = null;
}

function statusOf(seen: [string, Entry][]): GitHubStatus {
	const [oldest] = seen.map(([, entry]) => entry).sort((a, b) => a.silentSince - b.silentSince);
	const unanswered = seen.filter(([, entry]) => !entry.hasAnswer).map(([project]) => project);
	const silentSince = oldest === undefined ? null : new Date(oldest.silentSince).toISOString();

	return {
		answeredAt: unanswered.length === 0 ? silentSince : null,
		silentSince,
		unanswered,
		problem: oldest?.problem ?? null,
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
async function askWithGh(project: string, branches: string[]): Promise<string> {
	const [owner = "", name = ""] = project.split("/");
	const fields = [`query=${projectQuery(branches)}`, `owner=${owner}`, `name=${name}`];
	const args = ["api", "graphql", ...fields.flatMap((field) => ["--raw-field", field])];
	const { stdout } = await run("gh", args, {
		timeout: 15_000,
		env: { ...process.env, GH_PROMPT_DISABLED: "1", PATH },
	});

	return stdout;
}
