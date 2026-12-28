import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vite-plus/test";
import { startTestWindow, type TestWindow } from "./test-window.ts";

const BRANCH = "factory/7-a";
// Wider than any pane, with nowhere to break.
const LONG = `/var/${"folder/".repeat(60)}notes.ts`;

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

	// The one the factory opened shows as its task only.
	await waiting.getByRole("button", { name: "Pull request 12" }).waitFor();
	expect(await waiting.getByRole("button").count()).toBe(2);

	// The factory never ran in this one.
	await page.getByRole("option", { name: "notes" }).waitFor();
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
