import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vite-plus/test";
import { startTestWindow, type TestWindow } from "./test-window.ts";

const BRANCH = "factory/7-a";
// Wider than any pane, with nowhere to break.
const LONG = `/var/${"folder/".repeat(60)}notes.ts`;

const FILES = Array.from({ length: 300 }, (_, index) => ({
	filename: index === 0 ? LONG.slice(1) : `src/${index}.ts`,
	status: "modified" as const,
	additions: 1_500,
	deletions: 0,
	patch: `@@ -0,0 +1,1500 @@\n${`+${LONG}\n`.repeat(1_500).trimEnd()}`.slice(
		0,
		index < 2 ? undefined : 40,
	),
}));

let temp: string;
let mira: TestWindow;

beforeAll(async () => {
	const createdAt = new Date().toISOString();
	// The factory's have your name too.
	const yours = [
		{ number: 11, branch: BRANCH },
		{ number: 12, branch: "shortcuts" },
	].map((work) => ({
		...work,
		project: "acme/shop",
		title: `Pull request ${work.number}`,
		createdAt,
	}));

	temp = mkdtempSync(join(tmpdir(), "mira-browser-"));
	writeFactoryLogs();
	mira = await startTestWindow(temp, {
		projects: {
			"acme/shop": {
				open: [
					{ number: 7, title: "Sort notes" },
					{ number: 8, title: "Search notes" },
				],
				pullRequests: [11],
				files: { 11: FILES },
				previews: { 11: "https://shop-11.example.com/" },
				branch: { number: 11, headRefName: BRANCH, state: "OPEN", closedAt: null },
			},
			"acme/notes": { open: [], pullRequests: [] },
		},
		yours,
	});
}, 60_000);

afterAll(async () => {
	await mira?.close();
	rmSync(temp, { recursive: true, force: true });
});

it("opens a waiting task, whose main link leads to its pull request", async () => {
	const page = await mira.open();

	const waiting = page.getByRole("region", { name: "Waiting for you" });

	// Only the fake GitHub knows this title.
	await waiting.getByRole("button", { name: "Sort notes" }).click();

	const task = page.getByRole("region", { name: "Opened task" });
	const link = task.getByRole("link", { name: "Review PR #11" });

	expect(await link.getAttribute("href")).toBe("https://github.com/acme/shop/pull/11");

	const preview = task.getByRole("link", { name: "Open preview" });

	expect(await preview.getAttribute("href")).toBe("https://shop-11.example.com/");

	// The one the factory opened shows as its task only.
	await waiting.getByRole("button", { name: "Pull request 12" }).waitFor();
	expect(await waiting.getByRole("button").count()).toBe(2);

	// The factory never ran in this one.
	await page.getByRole("option", { name: "notes" }).waitFor();
}, 15_000);

it("shows what the pull request changes, with the keyboard alone", async () => {
	const page = await mira.open();
	const changes = page.getByRole("region", { name: "Opened task" }).getByLabel("Changes");

	await page.getByRole("button", { name: "Sort notes" }).click();
	await changes.getByText("300 files").waitFor();
	await changes.locator("summary").first().focus();
	await page.keyboard.press("Enter");
	// They are drawn just after it opens, and Tab would go past them before that.
	await changes.getByRole("listitem").first().waitFor();
	await page.keyboard.press("Tab");
	await page.keyboard.press("Tab");
	await page.keyboard.press("Enter");

	await changes.getByText("Added: ").first().waitFor({ state: "attached" });
	expect(await changes.getByRole("listitem").count()).toBe(300);
	expect(await changes.getByText("Added: ").count()).toBe(1_500);
}, 15_000);

it("moves nothing on the page when GitHub answers", async () => {
	const page = await mira.open();
	const task = page.getByRole("region", { name: "Opened task" });
	const below = task.getByText("Ask for changes").first();
	let answer = () => {};

	const isAnswered = new Promise<void>((resolve) => {
		answer = resolve;
	});

	await page.route(/\/(changes|merges|previews)\//, async (route) => {
		await isAnswered;
		await route.continue();
	});
	await page.getByRole("button", { name: "Sort notes" }).click();
	await task.getByText(LONG).first().waitFor({ state: "attached" });
	await task.getByText("asking GitHub…").waitFor();

	const before = await below.boundingBox();

	answer();
	await task.getByText("300 files").waitFor();
	await task.getByRole("button", { name: "Merge", disabled: false }).waitFor();
	await task.getByRole("link", { name: "Open preview" }).waitFor();

	expect(await below.boundingBox()).toEqual(before);
}, 15_000);

it.each(["Sort notes", "Search notes"])(
	"fits %s in its pane, whatever its log holds",
	async (title) => {
		const page = await mira.open();
		const task = page.getByRole("region", { name: "Opened task" });

		await page.getByRole("region", { name: "Tasks" }).getByRole("button", { name: title }).click();
		await task.getByText(LONG).first().waitFor({ state: "attached" });
		await task.locator("details").evaluateAll((all) => {
			for (const each of all) {
				each.setAttribute("open", "");
			}
		});

		const hidden = await task.evaluate((pane) => pane.scrollWidth - pane.clientWidth);

		expect(hidden).toBe(0);
	},
	15_000,
);

function writeFactoryLogs(): void {
	const ts = new Date().toISOString();
	const started = { ts, type: "delivery.started", project: "acme/shop" };
	const report = `\`\`\`\n${LONG}\n\`\`\``;

	writeLog("try-a", [
		{ ...started, ticket: "7", branch: BRANCH },
		{ ts, type: "run.started", stage: "review" },
		{ ts, type: "run.finished", next: "pr", summary: report },
		{ ts, type: "pr.opened", number: 11 },
		{ ts, type: "delivery.finished", outcome: "done" },
	]);
	// This process stands for the factory's, so the task is at work.
	writeLog("try-b", [
		{ ...started, ticket: "8", branch: "factory/8-b", pid: process.pid },
		{ ts, type: "run.started", stage: "triage" },
		{ ts, type: "run.activity", tool: "Read", summary: LONG },
	]);
}

function writeLog(id: string, events: object[]): void {
	const log = join(temp, "deliveries", id);

	mkdirSync(log, { recursive: true });
	writeFileSync(
		join(log, "events.jsonl"),
		events.map((event) => `${JSON.stringify(event)}\n`).join(""),
	);
}
