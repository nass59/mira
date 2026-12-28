import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vite-plus/test";
import { startTestWindow, type TestWindow } from "./test-window.ts";

const BRANCH = "factory/7-a";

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
	writeFactoryLog();
	mira = await startTestWindow(temp, {
		projects: {
			"acme/shop": {
				open: [{ number: 7, title: "Sort notes" }],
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
