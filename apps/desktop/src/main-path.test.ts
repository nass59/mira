import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { parseHandshake } from "@mira/contract/handshake";
import { type Browser, chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, expect, it } from "vite-plus/test";

const desktop = join(import.meta.dirname, "..");
// The core allows this Origin. Nothing listens there: the test answers for it, so `bun run dev` can stay open.
const ORIGIN = "http://localhost:1420";
const BRANCH = "factory/7-a";

let temp: string;
let core: ChildProcess;
let browser: Browser;

beforeAll(async () => {
	temp = mkdtempSync(join(tmpdir(), "mira-browser-"));
	execFileSync("vp", ["build", "--outDir", join(temp, "window"), "--logLevel", "error"], {
		cwd: desktop,
	});
	writeFactoryLog();
	writeFakeGh();
	core = spawn("bun", ["run", join(desktop, "../core/src/main.ts")], {
		env: { ...process.env, FACTORY_HOME: temp, PATH: `${temp}/bin:${process.env["PATH"]}` },
		stdio: ["ignore", "pipe", "inherit"],
	});
	browser = await chromium.launch({
		channel: "chrome",
		// Chrome would ask before a page reaches a program on this Mac. The app's WebView does not.
		args: ["--disable-features=LocalNetworkAccessChecks"],
	});
}, 60_000);

afterAll(async () => {
	await browser?.close();
	core?.kill();
	rmSync(temp, { recursive: true, force: true });
});

it("opens a waiting task, whose main link leads to its pull request", async () => {
	const page = await browser.newPage();

	page.setDefaultTimeout(5_000);

	await serveWindow(page);
	await page.addInitScript(actAsTauri, await handshakeLine());
	await page.goto(ORIGIN);

	const waiting = page.getByRole("region", { name: "Waiting for you" });

	// Only the fake GitHub knows this title.
	await waiting.getByRole("button", { name: "Sort notes" }).click();

	const task = page.getByRole("region", { name: "Opened task" });
	const link = task.getByRole("link", { name: "Review PR #11" });

	expect(await link.getAttribute("href")).toBe("https://github.com/acme/shop/pull/11");

	// The one the factory opened shows as its task only.
	await waiting.getByRole("button", { name: "Pull request 12" }).waitFor();
	expect(await waiting.getByRole("button").count()).toBe(2);

	// The factory never ran in this one.
	await page.getByRole("option", { name: "notes" }).waitFor();
}, 15_000);

function writeFactoryLog(): void {
	const log = join(temp, "deliveries/try-a");
	const ts = new Date().toISOString();
	const events = [
		{ ts, type: "delivery.started", project: "acme/shop", ticket: "7", branch: BRANCH },
		{ ts, type: "pr.opened", number: 11 },
		{ ts, type: "delivery.finished", outcome: "done" },
	];

	mkdirSync(log, { recursive: true });
	writeFileSync(
		join(log, "events.jsonl"),
		events.map((event) => `${JSON.stringify(event)}\n`).join(""),
	);
}

// First in the core's PATH, so the real gh is never run.
function writeFakeGh(): void {
	const now = new Date().toISOString();
	const pullRequest = { number: 11, headRefName: BRANCH, state: "OPEN", closedAt: null };
	const repository = {
		open: { nodes: [{ number: 7, title: "Sort notes", labels: { nodes: [] } }] },
		closed: { nodes: [] },
		pullRequests: { nodes: [{ number: 11 }] },
		branch0: { nodes: [pullRequest] },
	};

	const owned = { nameWithOwner: "acme/notes", createdAt: now, pushedAt: now };
	const viewer = {
		login: "acme",
		repositories: { nodes: [owned] },
		pullRequests: { nodes: [ownPullRequest(11, BRANCH), ownPullRequest(12, "shortcuts")] },
	};

	mkdirSync(join(temp, "bin"));
	writeFileSync(join(temp, "projects.json"), JSON.stringify({ data: { viewer } }));
	writeFileSync(join(temp, "answer.json"), JSON.stringify({ data: { repository } }));
	writeFileSync(
		join(temp, "bin/gh"),
		`#!/bin/sh\ncase "$*" in *viewer*) cat "${temp}/projects.json";; *) cat "${temp}/answer.json";; esac\n`,
		{ mode: 0o755 },
	);
}

// The factory's have your name too.
const ownPullRequest = (number: number, headRefName: string) => ({
	number,
	title: `Pull request ${number}`,
	isDraft: false,
	createdAt: new Date().toISOString(),
	headRefName,
	repository: {
		nameWithOwner: "acme/shop",
		createdAt: new Date().toISOString(),
		pushedAt: null,
		owner: { login: "acme" },
	},
	statusCheckRollup: { state: "SUCCESS" },
	closingIssuesReferences: { nodes: [] },
	timelineItems: { nodes: [] },
});

async function handshakeLine(): Promise<string> {
	// Safe: it was spawned with a pipe for stdout.
	for await (const line of createInterface({ input: core.stdout! })) {
		if (parseHandshake(line) !== undefined) {
			return line;
		}
	}

	throw new Error("The core exited without a handshake");
}

// Serves the built window, lets it reach the core, and cuts it off from everything else.
async function serveWindow(page: Page): Promise<void> {
	await page.route("**/*", (route) => {
		const { origin, hostname, pathname } = new URL(route.request().url());

		if (origin === ORIGIN) {
			const file = pathname === "/" ? "index.html" : pathname;

			return route.fulfill({ path: join(temp, "window", file) });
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
