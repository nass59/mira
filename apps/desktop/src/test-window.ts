import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { parseHandshake } from "@mira/contract/handshake";
import { type BrowserContextOptions, chromium, type Page } from "playwright-core";

const desktop = join(import.meta.dirname, "..");
// The core allows this Origin. Nothing listens there: `serveWindow` answers for it, so `bun run dev` can stay open.
const ORIGIN = "http://localhost:1420";

type FakeFile = {
	filename: string;
	sha: string;
	status: "added" | "modified" | "removed";
	additions: number;
	deletions: number;
	patch?: string;
	// All of it. Without it, GitHub does not answer about it.
	text?: string;
};

type FakeProject = {
	// Yours, unless they name an author.
	open: { number: number; title: string; labels?: string[]; author?: string }[];
	closed?: { number: number; title: string }[];
	// The numbers of the open ones.
	pullRequests: number[];
	// Those of them that are drafts.
	drafts?: number[];
	// The files of each, as GitHub's REST API gives them. Without them, it does not answer.
	files?: Record<number, FakeFile[]>;
	// The address of the preview of each. Without one, GitHub does not answer about it.
	previews?: Record<number, string>;
	branch?: { number: number; headRefName: string; state: "OPEN"; closedAt: null };
};

type FakePullRequest = {
	project: string;
	number: number;
	title: string;
	branch: string;
	createdAt: string;
	isDraft?: boolean;
	ci?: "SUCCESS" | "PENDING";
	issues?: number[];
};

// Projects are `owner/repo`, all yours.
export type FakeGitHub = {
	projects: Record<string, FakeProject>;
	yours: FakePullRequest[];
	// Of every pull request.
	description?: string;
	// Of every project. Without one, GitHub says that there is none.
	readme?: string;
	// The SVG of every project. Without one, they have no image.
	icon?: string;
};

export type TestWindow = {
	open(options?: BrowserContextOptions): Promise<Page>;
	// A page left open goes on drawing World, which slows down every test after it.
	closePages(): Promise<void>;
	close(): Promise<void>;
};

// The built window in Chrome, over the real core. Only `gh` and the Tauri shell are fakes. `home` is a temp folder
// that holds the factory's logs, and gets the rest.
export async function startTestWindow(home: string, github: FakeGitHub): Promise<TestWindow> {
	execFileSync("vp", ["build", "--outDir", join(home, "window"), "--logLevel", "error"], {
		cwd: desktop,
	});
	writeFakeGh(home, github);

	const core = spawn("bun", ["run", join(desktop, "../core/src/main.ts")], {
		env: { ...process.env, FACTORY_HOME: home, PATH: `${home}/bin:${process.env["PATH"]}` },
		stdio: ["ignore", "pipe", "inherit"],
	});
	const browser = await chromium
		.launch({
			channel: "chrome",
			// Chrome would ask before a page reaches a program on this Mac. The app's WebView does not.
			args: ["--disable-features=LocalNetworkAccessChecks"],
		})
		.catch((error: unknown) => {
			core.kill();

			throw error;
		});

	async function close() {
		await browser.close();
		core.kill();
	}

	try {
		const line = await handshakeLine(core);

		return {
			async open(options) {
				const page = await browser.newPage(options);

				page.setDefaultTimeout(5_000);

				await serveWindow(page, join(home, "window"));
				await page.addInitScript(actAsTauri, line);
				await page.goto(ORIGIN);

				return page;
			},
			async closePages() {
				await Promise.all(browser.contexts().map((context) => context.close()));
			},
			close,
		};
	} catch (error) {
		await close();

		throw error;
	}
}

// First in the core's PATH, so the real gh is never run.
function writeFakeGh(
	home: string,
	{ projects, yours, description = "", readme, icon }: FakeGitHub,
): void {
	const answers = join(home, "github");
	const now = new Date().toISOString();
	const owned = (nameWithOwner: string) => ({ nameWithOwner, createdAt: now, pushedAt: now });
	const viewer = {
		login: "acme",
		repositories: { nodes: Object.keys(projects).map(owned) },
		pullRequests: {
			nodes: yours.map((work) => ({
				title: work.title,
				...standing(work.number),
				...linesOf(projects[work.project]?.files?.[work.number] ?? []),
				isDraft: work.isDraft ?? false,
				createdAt: work.createdAt,
				headRefName: work.branch,
				repository: { ...owned(work.project), owner: { login: "acme" } },
				statusCheckRollup: { state: work.ci ?? "SUCCESS" },
				closingIssuesReferences: {
					nodes: (work.issues ?? []).map((number) => ({
						number,
						repository: { nameWithOwner: work.project },
					})),
				},
				timelineItems: { nodes: [] },
			})),
		},
	};
	const cases = Object.entries(projects).map(
		([project, { open, closed, pullRequests, drafts, branch }]) => {
			const [owner = "", name = ""] = project.split("/");
			const repository = {
				open: {
					nodes: open.map(({ labels = [], author, ...issue }) => ({
						...issue,
						viewerDidAuthor: author === undefined,
						author: { login: author ?? "acme" },
						labels: { nodes: labels.map((label) => ({ name: label })) },
					})),
				},
				closed: { nodes: closed ?? [] },
				pullRequests: {
					nodes: pullRequests.map((number) => ({
						...standing(number),
						isDraft: drafts?.includes(number) ?? false,
					})),
				},
				...(branch && { branch0: { nodes: [branch] } }),
			};
			const file = join(answers, `${owner}-${name}.json`);

			mkdirSync(answers, { recursive: true });
			writeFileSync(file, JSON.stringify({ data: { repository } }));

			return `*"owner=${owner} --raw-field name=${name}") cat "${file}";;`;
		},
	);

	const changes = Object.entries(projects).flatMap(([project, { files = {} }]) =>
		Object.entries(files).flatMap(([number, all]) => writeChanges(answers, project, number, all)),
	);

	// They name the project too, so they go before its own.
	const previewCases = Object.entries(projects).flatMap(([project, { previews = {} }]) =>
		Object.entries(previews).map(([number, url]) => writePreview(answers, project, number, url)),
	);

	// Each one is ready to be merged.
	const toMerge = {
		viewerPermission: "ADMIN",
		viewerDefaultMergeMethod: "SQUASH",
		mergeCommitAllowed: false,
		squashMergeAllowed: true,
		rebaseMergeAllowed: false,
		pullRequest: {
			state: "OPEN",
			isDraft: false,
			headRefOid: "any",
			baseRefName: "main",
			reviewDecision: null,
			mergeStateStatus: "CLEAN",
			isMergeQueueEnabled: false,
			baseRef: null,
		},
	};

	mkdirSync(join(home, "bin"));
	writeFileSync(join(answers, "merge.json"), JSON.stringify({ data: { repository: toMerge } }));
	writeFileSync(
		join(answers, "checks.json"),
		JSON.stringify({ data: { repository: { pullRequest: { commits: { nodes: [PASSED] } } } } }),
	);
	writeFileSync(
		join(answers, "description.json"),
		JSON.stringify({ data: { repository: { pullRequest: { body: description } } } }),
	);
	writeFileSync(
		join(answers, "reviews.json"),
		JSON.stringify({ data: { repository: { pullRequest: NO_REVIEWS } } }),
	);
	// Of an issue you sent to the factory.
	writeFileSync(
		join(answers, "labels.json"),
		JSON.stringify([{ name: "ready-for-agent" }, { name: "factory" }]),
	);
	writeFileSync(join(answers, "about.json"), JSON.stringify({ data: { repository: ABOUT } }));
	writeFileSync(
		join(answers, "readme.json"),
		JSON.stringify({
			path: "README.md",
			content: Buffer.from(readme ?? "").toString("base64"),
			encoding: "base64",
		}),
	);
	writeFileSync(
		join(answers, "icon-folders.json"),
		JSON.stringify({
			data: {
				repository: {
					folder0:
						icon === undefined
							? null
							: { entries: [{ name: "icon.svg", oid: "a1", size: icon.length }] },
				},
			},
		}),
	);
	writeFileSync(
		join(answers, "icon.json"),
		JSON.stringify({
			content: Buffer.from(icon ?? "").toString("base64"),
			encoding: "base64",
		}),
	);
	writeFileSync(join(answers, "yours.json"), JSON.stringify({ data: { viewer } }));
	writeFileSync(
		join(home, "bin/gh"),
		`#!/bin/sh\ncase "$*" in */labels*) cat "${answers}/labels.json";; */readme) ${readme === undefined ? `echo "gh: Not Found (HTTP 404)" >&2; exit 1` : `cat "${answers}/readme.json"`};; */git/blobs/a1) cat "${answers}/icon.json";; *folder0*) cat "${answers}/icon-folders.json";; *languages*) cat "${answers}/about.json";; *mergeStateStatus*) cat "${answers}/merge.json";; *reviewThreads*) cat "${answers}/reviews.json";; *contexts*) cat "${answers}/checks.json";; *"{ body }"*) cat "${answers}/description.json";; *"viewer {"*) cat "${answers}/yours.json";; ${previewCases.join(" ")} ${cases.join(" ")} ${changes.join(" ")} *) exit 1;; esac\n`,
		{ mode: 0o755 },
	);
}

// What every project is.
const ABOUT = {
	description: "Notes for shops",
	languages: { totalSize: 10, edges: [{ size: 10, node: { name: "TypeScript" } }] },
	defaultBranchRef: {
		target: {
			history: {
				nodes: [
					{
						messageHeadline: "Print notes",
						committedDate: "2026-01-15T10:00:00Z",
						url: "https://github.com/acme/shop/commit/a",
					},
				],
			},
		},
	},
};

// Those of every pull request.
const NO_REVIEWS = {
	reviews: { totalCount: 0, nodes: [] },
	reviewThreads: { totalCount: 0, nodes: [] },
};

// The checks of every pull request.
const PASSED = {
	commit: {
		statusCheckRollup: {
			contexts: {
				totalCount: 2,
				nodes: ["lint", "test"].map((name) => ({
					__typename: "CheckRun",
					name,
					conclusion: "SUCCESS",
					startedAt: "2026-12-29T10:00:00Z",
					detailsUrl: "https://github.com/acme/shop/actions/runs/1",
					checkSuite: { workflowRun: { event: "pull_request", workflow: { name: "CI" } } },
				})),
			},
		},
	},
};

function writePreview(answers: string, project: string, number: string, url: string): string {
	const [owner = "", name = ""] = project.split("/");
	const file = join(answers, `${owner}-${name}-${number}-preview.json`);
	const preview = {
		environment: "Preview",
		state: "ACTIVE",
		latestStatus: { environmentUrl: url },
	};
	const commits = { nodes: [{ commit: { deployments: { nodes: [preview] } } }] };

	writeFileSync(
		file,
		JSON.stringify({ data: { repository: { pullRequest: { state: "OPEN", commits } } } }),
	);

	return `*"pullRequest(number: ${number})"*"owner=${owner} --raw-field name=${name}") cat "${file}";;`;
}

// The answers about one pull request, and the cases of the fake gh that print them.
function writeChanges(answers: string, project: string, number: string, files: FakeFile[]) {
	const path = `repos/${project}/pulls/${number}`;
	const name = join(answers, `${project.replace("/", "-")}-${number}`);
	const size = {
		head: { sha: commitOf(number) },
		state: "open",
		base: { sha: commitOf(0) },
		commits: 2,
		changed_files: files.length,
		...linesOf(files),
	};

	writeFileSync(`${name}.json`, JSON.stringify(size));

	const pages = Array.from({ length: Math.ceil(files.length / 100) }, (_, index) => {
		const page = `${name}-${index + 1}.json`;

		writeFileSync(page, JSON.stringify(files.slice(index * 100, (index + 1) * 100)));

		return `*"${path}/files?per_page=100&page=${index + 1}") cat "${page}";;`;
	});

	const texts = files.flatMap(({ sha, text }) => {
		if (text === undefined) {
			return [];
		}

		const blob = join(answers, `${sha}.json`);
		const content = Buffer.from(text).toString("base64");

		writeFileSync(blob, JSON.stringify({ content, encoding: "base64" }));

		return [`*"/git/blobs/${sha}") cat "${blob}";;`];
	});

	return [`*"${path}") cat "${name}.json";;`, ...pages, ...texts];
}

const linesOf = (files: FakeFile[]) => ({
	additions: files.reduce((total, file) => total + file.additions, 0),
	deletions: files.reduce((total, file) => total + file.deletions, 0),
});

// Shaped as a real one, or the core refuses it.
const commitOf = (number: number | string) => String(number).padStart(40, "0");

// One that is ready for review.
const standing = (number: number) => ({
	number,
	isDraft: false,
	mergeable: "MERGEABLE",
	reviewDecision: null,
	headRefOid: commitOf(number),
	statusCheckRollup: { state: "SUCCESS" },
});

async function handshakeLine(core: ChildProcess): Promise<string> {
	// Safe: it was spawned with a pipe for stdout.
	for await (const line of createInterface({ input: core.stdout! })) {
		if (parseHandshake(line) !== undefined) {
			return line;
		}
	}

	throw new Error("The core exited without a handshake");
}

// Serves the built window, lets it reach the core, and cuts it off from everything else.
async function serveWindow(page: Page, folder: string): Promise<void> {
	await page.route("**/*", (route) => {
		const { origin, hostname, pathname } = new URL(route.request().url());

		if (origin === ORIGIN) {
			const file = pathname === "/" ? "index.html" : pathname;

			return route.fulfill({ path: join(folder, file) });
		}

		return hostname === "127.0.0.1" ? route.continue() : route.abort();
	});
}

// Runs in the page, in place of the Tauri shell: it hands over what the core printed, and accepts all other calls.
function actAsTauri(line: string): void {
	const callbacks = new Map<number, (message: unknown) => void>();

	Object.assign(window, {
		__TAURI_INTERNALS__: {
			metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main" } },
			transformCallback(callback: (message: unknown) => void) {
				callbacks.set(callbacks.size + 1, callback);

				return callbacks.size;
			},
			async invoke(command: string, args: { onEvent: { id: number } }) {
				if (command === "plugin:shell|spawn") {
					const message = { event: "Stdout", payload: line };

					callbacks.get(args.onEvent.id)?.({ index: 0, message });
				}

				return 1;
			},
		},
	});
}
