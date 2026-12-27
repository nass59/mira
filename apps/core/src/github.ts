import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { parseRepository, projectQuery, type Repository } from "@mira/contract/github";

export type GitHub = {
	// What is known right now. Asks again in the background when that is old, so a later call has the news.
	// `branches` lists, for each project to read, the ones whose pull request to look up.
	read(branches: ReadonlyMap<string, string[]>): {
		repositories: Map<string, Repository>;
		problems: string[];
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
	problem?: string | undefined;
};

export function openGitHub({ ask = askWithGh, maxAgeMs = 30_000 }: Options = {}): GitHub {
	const entries = new Map<string, Entry>();

	async function refresh(project: string, branches: string[], entry: Entry): Promise<void> {
		entry.asking = true;
		entry.askedAt = Date.now();

		try {
			entry.repository = parseRepository(await ask(project, branches));
			entry.problem = undefined;
		} catch (error) {
			// Keeps the last answer: old titles beat none.
			entry.problem = problemOf(error);
		} finally {
			entry.asking = false;
		}
	}

	function read(branches: ReadonlyMap<string, string[]>) {
		const repositories = new Map<string, Repository>();
		const problems = new Set<string>();

		for (const [project, asked] of branches) {
			const entry = entries.get(project) ?? { askedAt: Number.NEGATIVE_INFINITY, asking: false };

			entries.set(project, entry);

			if (!entry.asking && Date.now() - entry.askedAt >= maxAgeMs) {
				void refresh(project, asked, entry);
			}

			if (entry.repository !== undefined) {
				repositories.set(project, entry.repository);
			}

			if (entry.problem !== undefined) {
				problems.add(entry.problem);
			}
		}

		return { repositories, problems: [...problems] };
	}

	return { read };
}

// Undefined for a project GitHub does not know, such as a trial on a made-up one: the snapshot lists it as unread.
function problemOf(error: unknown): string | undefined {
	// Safe: both fields stay unknown until checked. A failed command's error carries its exit code and output.
	const { code, stdout } = (error ?? {}) as { code?: unknown; stdout?: unknown };

	if (code === "ENOENT") {
		return "Mira can't find the gh command, which it needs to read GitHub";
	}

	if (code === GH_SIGNED_OUT) {
		return "gh is signed out: run gh auth login in a terminal";
	}

	if (typeof stdout === "string" && stdout.includes('"NOT_FOUND"')) {
		return undefined;
	}

	return "GitHub can't be read right now, so titles and what waits for you may be out of date";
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
