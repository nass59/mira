import { readFileSync } from "node:fs";
import type { Snapshot, Try } from "@mira/contract/api";
import { Popover } from "@ui-sdk/react/popover";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import type { CoreStatus } from "./core-connection.ts";
import { Why } from "./status-line.tsx";
import { Screens } from "./screens.tsx";
import { at, githubAt, passed, step, aTry } from "./test-tries.ts";

function screen(tries: Try[], more: Partial<Snapshot> = {}, status: CoreStatus = "connected") {
	const html = renderToStaticMarkup(
		<Screens
			status={status}
			snapshot={{
				tries,
				queue: [],
				unread: [],
				github: githubAt(30),
				factoryOn: true,
				problems: [],
				...more,
			}}
			now={Date.parse(at(30))}
		/>,
	);

	return { html, text: html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ") };
}

describe("Now", () => {
	// A target on a link hands its click to the shell plugin, which may not open it: nothing would happen.
	it("leaves opening its links to the page's <base>", () => {
		const { html } = screen([aTry({ pullRequest: 8 })]);

		expect(html).toContain("<a ");
		expect(html).not.toContain("target=");
		expect(readFileSync("index.html", "utf8")).toContain('<base target="_blank" />');
	});

	it("shows running tasks, and links to GitHub", () => {
		const { html, text } = screen([aTry({ steps: [step("triage", 29)] })]);

		expect(text).toContain("1 task running");
		expect(html).toContain('href="https://github.com/acme/shop/issues/7"');
	});

	it("shows the model and the skills of a running task", () => {
		const steps = [step("implement", 29, { model: "claude-opus-5-5", skills: ["tdd"] })];

		expect(screen([aTry({ steps })]).text).toMatch(/Model claude-opus-5-5 .*Skills opened tdd/);
	});

	it("measures the day against the latest limits, without the tries the factory refused", () => {
		const { text } = screen([
			aTry({ id: "old", dailyLimits: { usd: 20, tries: 5 } }),
			aTry({
				id: "new",
				dailyLimits: { usd: 30, tries: 10 },
				steps: [passed("implement", 0, 9, 4.5, "review")],
			}),
			aTry({ id: "refused", state: "handed_back", endedAt: at(0) }),
		]);

		expect(text).toMatch(/Spent today \$4\.50 of \$30 /);
		expect(text).toMatch(/Tries today 2 of 10/);
	});

	it("marks the day's cost from 80% of its limit", () => {
		const spending = (usd: number) =>
			screen([
				aTry({
					dailyLimits: { usd: 30, tries: 10 },
					steps: [passed("implement", 0, 9, usd, "review")],
				}),
			]).html;

		expect(spending(23.99)).not.toContain('data-close="true"');
		expect(spending(24)).toContain('data-close="true"');
	});

	it("counts what waits for you beside the screen and each project, not what runs", () => {
		const { text, html } = screen([
			aTry({ state: "review", needsYou: true, endedAt: at(5) }),
			aTry({ id: "b", issue: "8", project: "acme/notes" }),
		]);

		expect(text).toContain("Now 1 waiting");
		expect(html).toContain('aria-label="shop, 1 waiting"');
		expect(html).toContain('aria-label="notes"');
	});

	it.each([
		{ why: "no limit is known", tries: [aTry()] },
		{
			why: "projects have different limits",
			tries: [
				aTry({ dailyLimits: { usd: 30, tries: 10 } }),
				aTry({ project: "acme/notes", dailyLimits: { usd: 5, tries: 10 } }),
			],
		},
	])("shows only what was spent while $why", ({ tries }) => {
		const { text } = screen(tries);

		expect(text).toContain("Spent today $0.00");
		expect(text).not.toContain("Tries today");
	});

	it("lists the tasks finished today, newest first, and not older ones", () => {
		const done = (issue: string, end: number) =>
			aTry({
				id: issue,
				issue,
				state: "merged",
				endedAt: at(end),
				pullRequest: Number(issue) + 1,
				steps: [passed("implement", 0, end, 2, "end")],
			});
		const { text } = screen([done("1", -2 * 24 * 60), done("2", 5), done("3", 9)]);

		expect(text).toContain("Nothing is running");
		expect(text).toMatch(/Merged.*Issue # ?3.*PR # ?4.*Merged.*Issue # ?2/);
		expect(text).not.toMatch(/Issue # ?1\b/);
		expect(text).toContain("Spent today $4.00");
	});

	it("shows an issue once while a new try runs, with the cost of all its tries", () => {
		const { text } = screen([
			aTry({
				id: "a",
				state: "handed_back",
				endedAt: at(5),
				steps: [passed("triage", 0, 5, 2, "end")],
			}),
			aTry({ id: "b", startedAt: at(20), steps: [step("triage", 20)] }),
		]);

		expect(text).toContain("1 task running");
		expect(text).toContain("10m, $2.00 + this step, 2 tries");
		expect(text).not.toContain("Finished today");
	});

	it("asks you to start the factory again for an interrupted task, with the command to copy", () => {
		const { text } = screen([
			aTry({ state: "interrupted", needsYou: true, steps: [step("implement", 20)] }),
		]);

		expect(text).toContain("Nothing is running");
		expect(text).toMatch(
			/Waiting for you 1 The factory stopped during this task .* for 10m factory dev Copy/,
		);
	});

	it("says when a log can't be read, and when the core is gone, without hiding the tasks", () => {
		const { text } = screen(
			[aTry()],
			{ problems: ["The log of try b can't be opened"] },
			"disconnected",
		);

		expect(text).toContain("The log of try b can&#x27;t be opened");
		expect(text).toContain("This screen may be out of date");
		expect(text).toContain("1 task running");
	});

	it("says what to do when the core stopped for good", () => {
		expect(screen([aTry()], {}, "stopped").text).toContain("Quit Mira and open it again");
	});

	it("names a task by its issue's title, and by its number while the title is unknown", () => {
		const { html } = screen([
			aTry({ id: "a", title: "Remember the currency" }),
			aTry({ id: "b", issue: "8" }),
		]);

		expect(html).toMatch(/<h2><button[^>]*>Remember the currency<\/button><\/h2>/);
		expect(html).toMatch(/<h2><button[^>]*>Issue #8<\/button><\/h2>/);
	});

	it("says what each task waits for, the longest wait first", () => {
		const waiting = { needsYou: true, startedAt: at(0) };
		const { html, text } = screen([
			aTry({ ...waiting, id: "a", state: "review", pullRequest: 8, endedAt: at(20) }),
			aTry({
				...waiting,
				id: "b",
				issue: "8",
				state: "needs_info",
				title: "Sync notes",
				endedAt: at(5),
			}),
		]);

		expect(text).toMatch(
			/Waiting for you 2 .*Answer the question on the issue Sync notes shop, for 25m/,
		);
		expect(text).toMatch(/for 25m.*Review the pull request.*for 10m/);
		expect(html).toContain('href="https://github.com/acme/shop/pull/8"');
	});

	it("shows a draft as waiting for CI, then counts your wait from when it was ready", () => {
		const ended = { pullRequest: 8, endedAt: at(10) };

		const inCi = screen([aTry({ ...ended, state: "ci" })]).text;

		expect(inCi).toContain("Waiting for CI");
		expect(inCi).toContain("All clear. Nothing needs you.");

		const isReady = { ...ended, state: "review" as const, readyAt: at(25), needsYou: true };

		expect(screen([aTry(isReady)]).text).toMatch(/Review the pull request.*for 5m/);
	});

	it("asks you to fix a draft whose CI failed, with a link to it", () => {
		const failed = aTry({
			state: "ci_failed",
			pullRequest: 8,
			endedAt: at(10),
			ciFailedAt: at(25),
			needsYou: true,
		});
		const { html, text } = screen([failed]);
		// The task's own card links to it too.
		const waiting = html.slice(html.indexOf('id="waiting"'), html.indexOf('id="next"'));

		expect(text).toMatch(/Fix the pull request: CI failed.*for 5m/);
		expect(waiting).toContain('href="https://github.com/acme/shop/pull/8"');
	});

	it("lists the issues that start next", () => {
		const queue = [{ project: "acme/notes", issue: "38", title: "Sort notes by last edit" }];
		const { html, text } = screen([aTry()], { queue });

		expect(text).toMatch(/Up next 1 .*Sort notes by last edit/);
		expect(html).toContain('href="https://github.com/acme/notes/issues/38"');
	});

	it("says the queue won't start while the factory is off, with the command to copy", () => {
		const queue = [{ project: "acme/notes", issue: "38", title: "Sort notes by last edit" }];
		const off = screen([], { queue, factoryOn: false }).text;

		expect(off).toContain("Factory off");
		expect(off).toMatch(
			/Up next 1 The factory is off, so this issue won&#x27;t start\. factory dev Copy/,
		);

		const on = screen([], { queue }).text;

		expect(on).toContain("Factory on");
		expect(on).not.toContain("factory dev");
	});

	it("only says so in the status line while nothing is queued", () => {
		const { text } = screen([], { factoryOn: false });

		expect(text).toContain("Factory off");
		expect(text).not.toContain("factory dev");
	});

	it("does not call the queue empty when GitHub gave nothing", () => {
		const { text } = screen([aTry()], { unread: ["acme/shop"] });

		expect(text).not.toContain("No labelled issue is waiting");
		expect(text).toContain("Nothing from GitHub for acme/shop");
	});

	const clock = (minute: number) =>
		new Date(at(minute)).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

	it("changes nothing on screen for a silence shorter than 2 minutes", () => {
		const problem = { text: "The gh command is signed out.", command: "gh auth login" };
		const { text } = screen([aTry()], { github: githubAt(29, { problem }) });

		expect(text).toContain("All clear. Nothing needs you.");
		expect(text).toContain(`GitHub checked ${clock(29)}`);
		expect(text).not.toContain("Can&#x27;t check GitHub");
	});

	it("says it can't check GitHub after 2 minutes, not that all is clear or the queue empty", () => {
		const { html, text } = screen([aTry()], { github: githubAt(28) });

		expect(text).toContain(`Can&#x27;t check GitHub. Last checked ${clock(28)}`);
		expect(html).toMatch(/class="status"[^>]*data-tone="warn"|data-tone="warn"[^>]*class="status"/);
		expect(text).not.toContain("All clear");
		expect(text).not.toContain("No labelled issue is waiting");
	});

	it("keeps the last known list while it can't check GitHub", () => {
		const { text } = screen(
			[aTry({ state: "review", needsYou: true, endedAt: at(5), pullRequest: 8 })],
			{ github: githubAt(20) },
		);

		expect(text).toMatch(/Can&#x27;t check GitHub\. Last checked .*Review the pull request/);
	});

	it("does not say all is clear before GitHub's first answer", () => {
		const { text } = screen([aTry()], { github: githubAt(29, { answeredAt: null }) });

		expect(text).toContain("Checking GitHub…");
		expect(text).not.toContain("All clear");
	});

	it("explains why it can't check GitHub, with the command to copy", () => {
		const problem = { text: "The gh command is signed out.", command: "gh auth login" };
		const html = renderToStaticMarkup(
			<Popover>
				<Why factoryOn github={githubAt(20, { problem })} now={Date.parse(at(30))} />
			</Popover>,
		);

		expect(html).toContain("The gh command is signed out.");
		expect(html).toContain("<code>gh auth login</code>");
	});

	it("shows words from a log as text, never as markup", () => {
		const lastAction = { at: at(29), tool: "Bash", summary: "<img src=x onerror=alert(1)>" };
		const { html } = screen([aTry({ steps: [step("implement", 1, { lastAction })] })]);

		expect(html).not.toContain("<img src=x");
	});
});
