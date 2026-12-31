import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Locator, Page } from "playwright-core";
import { afterAll, afterEach, beforeAll, expect, it } from "vite-plus/test";
import { startTestWindow, type TestWindow } from "./test-window.ts";

const BRANCH = "factory/7-a";
// Wider than any pane, with nowhere to break.
const LONG = `/var/${"folder/".repeat(60)}notes.ts`;

// A project whose name is wider than the sidebar.
const WIDE = "a-very-wide-name-for-one-project";

const FILES = Array.from({ length: 300 }, (_, index) => ({
	filename: index === 0 ? LONG.slice(1) : `src/${index}.ts`,
	sha: `content-${index}`,
	status: "modified" as const,
	additions: 1_500,
	deletions: 0,
	patch: `@@ -0,0 +1,1500 @@\n${`+${LONG}\n`.repeat(1_500).trimEnd()}`.slice(
		0,
		index < 2 ? undefined : 40,
	),
}));

// Its line 100 changed.
const TALL = {
	filename: "src/2.ts",
	sha: "c".repeat(40),
	status: "modified" as const,
	additions: 1,
	deletions: 1,
	patch:
		"@@ -97,7 +97,7 @@\n line 97\n line 98\n line 99\n-old\n+line 100\n line 101\n line 102\n line 103",
	text: Array.from({ length: 300 }, (_, index) => `line ${index + 1}\n`).join(""),
};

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
					{ number: 9, title: `Pin ${LONG}`, author: "someone" },
				],
				pullRequests: [11],
				files: { 11: [...FILES.slice(0, 2), TALL, ...FILES.slice(3)] },
				previews: { 11: "https://shop-11.example.com/" },
				branch: { number: 11, headRefName: BRANCH, state: "OPEN", closedAt: null },
			},
			"acme/notes": { open: [], pullRequests: [] },
			[`acme/${WIDE}`]: { open: [], pullRequests: [] },
		},
		yours,
		icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>',
		description: `<!-- Say why -->\n${LONG}\n\n| a |\n|---|\n| \`${LONG}\` |`,
		readme: `# Notes\n\n<p align="center"><img src="https://example.com/a.png" alt="A shop"></p>\n\n[Docs](docs/a.md)\n\n| Station | Workflow | What it may do |\n|---|---|---|\n| Intake | \`intake.yml\` | ${"Open one issue for each new item. ".repeat(9)} |\n\n${LONG}\n\n\`\`\`\n${LONG}\n\`\`\``,
	});
}, 60_000);

afterEach(() => mira?.closePages());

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
	// Past the first file's box.
	await page.keyboard.press("Tab");
	await page.keyboard.press("Tab");
	await page.keyboard.press("Enter");

	await changes.getByText("Added: ").first().waitFor({ state: "attached" });
	expect(await changes.getByRole("listitem").count()).toBe(300);
	expect(await changes.getByText("Added: ").count()).toBe(1_500);

	// The lines of the diff are one stop, before the box.
	await page.keyboard.press("Tab");
	expect(await page.evaluate(() => document.activeElement?.ariaLabel)).toContain("Write a note");
	await page.keyboard.press("Tab");
	await page.keyboard.press("Space");
	await changes.getByText("1 of 300 files reviewed").waitFor();

	expect(await changes.getByText("Added: ").count()).toBe(0);

	await page.reload();
	await page.getByRole("button", { name: "Sort notes" }).click();
	await changes.getByText("1 of 300 files reviewed").waitFor();
}, 15_000);

it("shows more of a file around a change, and does not move what you read", async () => {
	const page = await mira.open();
	const changes = page.getByRole("region", { name: "Opened task" }).getByLabel("Changes");
	const read = changes.getByText(/^(Added: )?line 100$/).last();
	const placeOf = async () => Math.round((await read.boundingBox())?.y ?? 0);

	// Chrome holds the page still by itself. The app's WebView does not.
	await page.addStyleTag({ content: "* { overflow-anchor: none !important }" });
	await page.getByRole("button", { name: "Sort notes" }).click();
	await changes.getByText("300 files").click();
	await changes.getByText("src/2.ts", { exact: true }).click();

	const above = changes.getByRole("button", { name: "Show more before line 97" });

	await above.scrollIntoViewIfNeeded();

	const place = await placeOf();

	await above.click();
	await changes.getByText("line 77", { exact: true }).waitFor({ state: "attached" });

	expect(await changes.getByText("line 76", { exact: true }).count()).toBe(0);
	expect(await placeOf()).toBe(place);

	await changes.getByRole("button", { name: "Show more after line 103" }).click();
	await changes.getByText("line 123", { exact: true }).waitFor({ state: "attached" });
	expect(await placeOf()).toBe(place);
}, 15_000);

it("snoozes with the keyboard alone, and goes on to what waits next", async () => {
	const page = await mira.open();
	const waiting = page.getByRole("region", { name: "Waiting for you" });

	await waiting.getByRole("button", { name: "Sort notes" }).click();
	await page.keyboard.press("s");
	await page.getByRole("menuitem", { name: "Until tomorrow morning" }).waitFor();
	await page.keyboard.press("Enter");

	await page.getByText("Snoozed 1").waitFor();
	expect(await waiting.getByRole("button").count()).toBe(1);

	const next = waiting.getByRole("button", { name: "Pull request 12" });

	expect(await next.evaluate((row) => row === document.activeElement)).toBe(true);
	expect(await next.getAttribute("aria-current")).toBe("true");

	// Once nothing waits next, the same key undoes it.
	await page.keyboard.press("s");
	await page.keyboard.press("Enter");
	await page.getByRole("heading", { name: "Nothing else needs you" }).waitFor();
	await page.keyboard.press("s");
	await next.waitFor();
}, 15_000);

it("decides with the keyboard alone, and never merges with one key", async () => {
	const page = await mira.open();
	const task = page.getByRole("region", { name: "Opened task" });
	const ask = page.getByRole("alertdialog", { name: "Merge PR #11?" });
	const box = task.getByRole("textbox", { name: "What to change" });

	await page.getByRole("button", { name: "Sort notes" }).click();
	await task.getByRole("button", { name: "Merge", disabled: false }).waitFor();
	await page.keyboard.press("m");
	await ask.waitFor();
	// Nothing under the dialog.
	await page.keyboard.press("m");
	await page.keyboard.press("c");

	expect(await box.isVisible()).toBe(false);

	await page.keyboard.press("Escape");
	await ask.waitFor({ state: "hidden" });

	// In the snooze menu, a letter goes to a choice.
	await page.keyboard.press("s");
	await page.getByRole("menuitem", { name: "Until Monday" }).waitFor();
	await page.keyboard.press("m");

	expect(await ask.isVisible()).toBe(false);

	await page.keyboard.press("Escape");
	await page.getByRole("menuitem").first().waitFor({ state: "hidden" });
	await page.keyboard.press("c");
	await page.keyboard.type("camels?");

	expect(await box.inputValue()).toBe("camels?");
	expect(await ask.isVisible()).toBe(false);
}, 15_000);

it("shows every shortcut with ?, then puts you back in the list", async () => {
	const page = await mira.open();
	const row = page.getByRole("button", { name: "Sort notes" });
	const shortcuts = page.getByRole("dialog", { name: "Shortcuts" });

	await row.click();
	await page.keyboard.press("?");
	await shortcuts.getByText("Ask for changes").waitFor();
	await page.keyboard.press("Escape");
	await shortcuts.waitFor({ state: "hidden" });

	expect(await row.evaluate((one) => one === document.activeElement)).toBe(true);
}, 15_000);

it("forgets a snooze that ended while Mira was closed, and keeps one that goes on", async () => {
	const page = await mira.open();
	const waiting = page.getByRole("region", { name: "Waiting for you" });
	const goesOn = "acme/shop#12 never acme/shop#12 review";

	await waiting.getByRole("button", { name: "Sort notes" }).waitFor();
	await page.evaluate(
		(stored) => localStorage.setItem("snoozes", stored),
		`acme/shop#7 1000 try-a review\n${goesOn}`,
	);
	await page.reload();
	await page.waitForFunction((left) => localStorage.getItem("snoozes") === left, goesOn);

	await waiting.getByRole("button", { name: "Sort notes" }).waitFor();
	expect(await waiting.getByRole("button").count()).toBe(1);
}, 15_000);

it("moves nothing on the page when GitHub answers", async () => {
	const page = await mira.open();
	const task = page.getByRole("region", { name: "Opened task" });
	const below = task.getByText("Ask for changes").first();
	let answer = () => {};

	const isAnswered = new Promise<void>((resolve) => {
		answer = resolve;
	});

	await page.route(/\/(changes|checks|merges|previews|reviews)\//, async (route) => {
		await isAnswered;
		await route.continue();
	});
	await page.getByRole("button", { name: "Sort notes" }).click();
	await task.getByText(LONG).first().waitFor({ state: "attached" });
	await task.getByText("asking GitHub…").first().waitFor();

	const before = await below.boundingBox();

	answer();
	await task.getByText("300 files").waitFor();
	await task.getByText("2/2 passed").waitFor();
	await task.getByText("nothing left to answer").waitFor();
	await task.getByRole("button", { name: "Merge", disabled: false }).waitFor();
	await task.getByRole("link", { name: "Open preview" }).waitFor();

	expect(await below.boundingBox()).toEqual(before);
}, 15_000);

it.each(["home", "world", "history"])(
	"opens on %s with everything in its place, before anything is known",
	async (screen) => {
		const page = await mira.open();
		let answer = () => {};

		const isAnswered = new Promise<void>((resolve) => {
			answer = resolve;
		});

		await page.route(/\/tries\?|\/tries$/, async (route) => {
			await isAnswered;
			await route.continue();
		});
		await page.evaluate((name) => localStorage.setItem("screen", name), screen);
		await page.reload();
		await page.getByRole("status").getByText("Mira is loading").waitFor({ state: "attached" });

		const before = await placesOf(page);

		expect(await page.locator("body").innerText()).not.toMatch(/\d|All clear/);

		answer();
		await page.getByRole("option", { name: "notes" }).waitFor();

		expect(before.length).toBeGreaterThan(8);
		expect(await placesOf(page)).toEqual(before);
	},
	15_000,
);

// Where each part of the sidebar and of the screen starts, and how tall Home's block and World's picture are.
const placesOf = (page: Page) =>
	page.evaluate(() => {
		const list = document.querySelector('[aria-label="Tasks"]');
		const parts = [
			...document.querySelectorAll(
				"aside > *, .always-dark, [data-full], [data-full] > *:not(ul, [data-later])",
			),
			...[list?.querySelector("header"), list?.querySelector("li")].filter((part) => part != null),
		];

		return parts.map((part) => {
			const { x, y, height } = part.getBoundingClientRect();

			return { x, y, height: part.matches("header, .always-dark") ? Math.round(height) : null };
		});
	});

it("shows the image of a project in place of its letter, and moves nothing", async () => {
	const page = await mira.open();
	const row = page.getByRole("option", { name: "shop" });
	const parts = () =>
		row.evaluate((option) =>
			[option, ...option.children].map((part) => JSON.stringify(part.getBoundingClientRect())),
		);
	let answer = () => {};

	const isAnswered = new Promise<void>((resolve) => {
		answer = resolve;
	});

	await page.route(/\/icons\//, async (route) => {
		await isAnswered;
		await route.continue();
	});
	await page.reload();
	await row.locator("[data-letters=S]").waitFor();

	const before = await parts();

	answer();
	await row.locator("img").waitFor();

	expect(await row.locator("img").evaluate((image: HTMLImageElement) => image.decode())).toBe(
		undefined,
	);
	expect(await parts()).toEqual(before);

	// Beside its name in what you open too.
	for (const title of ["Sort notes", "Pull request 12"]) {
		await page.getByRole("button", { name: title }).click();
		await page
			.getByRole("region", { name: /^Opened / })
			.locator("img[src^=data]")
			.waitFor();
	}
}, 15_000);

it("fits every project in the sidebar, however long its name", async () => {
	const page = await mira.open();
	const row = page.getByRole("option", { name: WIDE });

	await row.waitFor();

	const hidden = await row.evaluate((option) => {
		const section = option.closest("section")!;

		return section.scrollWidth - section.clientWidth;
	});

	expect(hidden).toBe(0);
}, 15_000);

it("keeps Merge next to the checks, above the description", async () => {
	const page = await mira.open();
	const opened = page.getByRole("region", { name: "Opened pull request" });

	await page.getByRole("button", { name: "Pull request 12" }).click();
	await opened.getByText(LONG).first().waitFor();

	const tops = await Promise.all(
		[
			opened.getByRole("button", { name: "Merge" }),
			opened.getByLabel("Checks"),
			opened.getByLabel("Description"),
			opened.getByLabel("Reviews"),
			opened.getByLabel("Changes"),
		].map(async (part) => (await part.boundingBox())?.y ?? Number.NaN),
	);

	expect(tops).toEqual([...tops].sort((a, b) => a - b));
	expect(tops).not.toContain(Number.NaN);
}, 15_000);

it.each(["Sort notes", "Search notes", "Pull request 12"])(
	"fits %s in its pane, whatever its log holds",
	async (title) => {
		const page = await mira.open();
		const task = page.getByRole("region", { name: /^Opened / });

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

it("opens a project's page from the sidebar, which loads nothing by itself", async () => {
	const page = await mira.open();
	const asked: string[] = [];

	page.on("request", (request) => asked.push(request.url()));
	await page.getByRole("button", { name: "About shop" }).click();

	const main = page.getByRole("main");
	const docs = main.getByRole("link", { name: "Docs" });

	expect(await docs.getAttribute("href")).toBe("https://github.com/acme/shop/blob/HEAD/docs/a.md");
	await main.getByText("Image: A shop").waitFor();
	expect(asked.filter((url) => url.includes("example.com"))).toEqual([]);
	expect(await main.evaluate((pane) => pane.scrollWidth - pane.clientWidth)).toBe(0);

	// A column is never narrower than its words.
	for (const word of ["Station", "intake.yml"]) {
		const lines = await main.getByText(word, { exact: true }).evaluate((cell) => {
			const range = document.createRange();

			range.selectNodeContents(cell);

			return new Set([...range.getClientRects()].map(({ top }) => top)).size;
		});

		expect(lines).toBe(1);
	}

	await main.getByRole("button", { name: "Sort notes" }).click();
	await page
		.getByRole("region", { name: "Opened task" })
		.getByRole("link", { name: "Review PR #11" })
		.waitFor();
}, 15_000);

it("sends an issue to the factory from the project's page, with the keyboard alone", async () => {
	const page = await mira.open();
	const issues = page.getByRole("region", { name: "Open issues" });

	await page.getByRole("button", { name: "About shop" }).click();
	// The factory started the other two.
	await issues.getByRole("listitem").first().waitFor();
	expect(await issues.getByRole("listitem").count()).toBe(1);

	await issues.getByRole("button", { name: "Send to the factory" }).focus();
	await page.keyboard.press("Enter");

	const ask = page.getByRole("alertdialog", { name: "Send issue #9 to the factory?" });

	await ask.getByText("someone wrote it").waitFor();
	expect(await ask.evaluate((dialog) => dialog.scrollWidth - dialog.clientWidth)).toBe(0);
	// It starts on Cancel.
	await page.keyboard.press("Tab");
	await page.keyboard.press("Enter");
	await issues.getByText("In Up next").waitFor();

	expect(await page.evaluate(() => document.activeElement?.textContent)).toBe("In Up next");
}, 15_000);

it("keeps the projects and the status in the smallest window, and scrolls to them in a larger page", async () => {
	const page = await mira.open({ viewport: { width: 800, height: 560 } });
	const projects = page.getByRole("listbox", { name: "Projects" });
	const status = page.getByRole("button", { name: /^Factory o/ });

	await projects.getByRole("option", { name: "notes" }).waitFor();

	const placed = await projects.evaluate((list) => {
		const { bottom } = list.closest("section")!.getBoundingClientRect();
		const options = [...list.querySelectorAll('[role="option"]')];

		return options.filter((option) => option.getBoundingClientRect().bottom <= bottom).length;
	});

	expect(placed).toBeGreaterThanOrEqual(3);

	const box = await status.boundingBox();

	expect((box?.y ?? Number.NaN) + (box?.height ?? 0)).toBeLessThanOrEqual(560);

	// The first window at 200%.
	await page.setViewportSize({ width: 680, height: 400 });

	const cut = await projects.evaluate((list) => {
		const section = list.closest("section")!;

		return section.scrollHeight - section.clientHeight;
	});

	expect(cut).toBe(0);
}, 15_000);

it("changes the list's width with clicks alone, and remembers it", async () => {
	const page = await mira.open({ viewport: { width: 1360, height: 800 } });
	const handle = page.getByRole("separator", { name: "Resize the list" });
	const list = page.getByRole("region", { name: "Tasks" });
	const width = async () => Math.round((await list.boundingBox())?.width ?? 0);

	await page.getByRole("button", { name: "Sort notes" }).waitFor();
	expect(await width()).toBe(396);

	await handle.click();
	await expect.poll(width).toBe(640);
	await handle.click();
	await expect.poll(width).toBe(300);

	await handle.click();
	await expect.poll(width).toBe(396);

	await page.reload();
	await page.getByRole("button", { name: "Sort notes" }).waitFor();
	await expect.poll(width).toBe(396);

	// A drag is not a click too.
	const box = await handle.boundingBox();
	const x = (box?.x ?? 0) + 4;

	await page.mouse.move(x, 400);
	await page.mouse.down();
	await page.mouse.move(x + 100, 400, { steps: 5 });
	await page.mouse.up();
	await expect.poll(width).toBe(496);
}, 15_000);

it("gives every line number of a diff a target of 24px", async () => {
	const page = await mira.open();
	const changes = page.getByRole("region", { name: "Opened task" }).getByLabel("Changes");

	await page.getByRole("button", { name: "Sort notes" }).click();
	await changes.getByText("300 files").click();
	await changes.getByText("src/2.ts", { exact: true }).click();

	const number = changes.getByRole("button", { name: /^Write a note on/ }).last();

	await number.waitFor();

	const box = await number.boundingBox();

	expect(box?.height).toBeGreaterThanOrEqual(24);
	expect(box?.width).toBeGreaterThanOrEqual(24);
}, 15_000);

// Not on CI: without a graphics card, each picture takes it many seconds.
it.skipIf(process.env["CI"] !== undefined)(
	"turns World without a drag",
	async () => {
		// Small, so a Mac that draws without its graphics card is fast enough too.
		const page = await mira.open({
			reducedMotion: "reduce",
			viewport: { width: 800, height: 560 },
		});
		const label = page.locator('main [data-place="acme/shop "]');
		const place = () => label.evaluate((one) => one.style.transform);
		const drawn = { timeout: 15_000 };

		await page.getByRole("navigation", { name: "Screens" }).getByText("World").click();
		await expect.poll(place, drawn).toMatch(/^translate/);

		const before = await place();

		await page.getByRole("button", { name: "Turn left" }).click(drawn);
		await expect.poll(place, drawn).not.toBe(before);
		await page.getByRole("button", { name: "Turn right" }).click(drawn);
		await expect.poll(place, drawn).toBe(before);
	},
	60_000,
);

it("puts the buttons of a pull request below its title when there is no room beside it", async () => {
	const page = await mira.open({ viewport: { width: 1360, height: 800 } });
	const task = page.getByRole("region", { name: "Opened task" });
	const boxOf = async (part: Locator) => {
		const box = await part.boundingBox();

		return {
			top: box?.y ?? Number.NaN,
			bottom: (box?.y ?? Number.NaN) + (box?.height ?? 0),
			height: box?.height,
		};
	};

	const title = task.getByRole("heading", { name: "Sort notes" });
	const snooze = task.getByRole("button", { name: /^Snooze/ });

	await page.getByRole("button", { name: "Sort notes" }).click();
	expect((await boxOf(snooze)).top).toBeLessThan((await boxOf(title)).bottom);
	expect((await boxOf(task.locator("[data-main-link]"))).height).toBe(36);
	expect((await boxOf(snooze)).height).toBe(36);

	// The first window at 200%.
	await page.setViewportSize({ width: 680, height: 400 });
	expect((await boxOf(snooze)).top).toBeGreaterThanOrEqual((await boxOf(title)).bottom);
}, 15_000);

it("gives each task in World a line for its title in the smallest window", async () => {
	const page = await mira.open({ viewport: { width: 800, height: 560 } });

	// The rows are there without the picture, which freezes the page on CI: it has no graphics card.
	await page.evaluate(() => {
		HTMLCanvasElement.prototype.getContext = () => null;
	});
	await page.getByRole("navigation", { name: "Screens" }).getByText("World").click();

	const row = page.getByRole("list", { name: "Tasks on the machines" }).getByRole("listitem");
	const title = row.first().getByRole("button");

	await title.waitFor();

	const stage = await row.first().locator("span").first().boundingBox();
	const line = await title.boundingBox();

	expect(line?.x).toBe(stage?.x);
	expect(line?.y).toBeGreaterThan(stage?.y ?? Number.NaN);
}, 15_000);

it("gives the bar of every day the same width in a narrow pane", async () => {
	const page = await mira.open({ viewport: { width: 1081, height: 720 } });

	await page.getByRole("navigation", { name: "Screens" }).getByText("History").click();

	const bars = page.getByRole("region", { name: "By day" }).locator("ol [role=img] > :first-child");

	await bars.first().waitFor({ state: "attached" });

	const widths = await bars.evaluateAll((all) =>
		all.map((bar) => bar.getBoundingClientRect().width),
	);

	expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
}, 15_000);

function writeFactoryLogs(): void {
	const ts = new Date().toISOString();
	const caps = { dayUsd: 30, deliveriesPerDay: 10 };
	const started = { ts, type: "delivery.started", project: "acme/shop", caps };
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
