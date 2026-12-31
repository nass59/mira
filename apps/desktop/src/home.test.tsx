import { readFileSync } from "node:fs";
import type { Snapshot, Try } from "@mira/contract/api";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
import type { CoreStatus } from "./core-connection.ts";
import { Mira } from "./test-mira.tsx";
import { at, githubAt, passed, outsideWork, projectsOf, step, aTry } from "./test-tries.ts";

// Rendered under Node, which has none.
beforeAll(() => {
	vi.stubGlobal("localStorage", { getItem: () => null });
});

function screen(tries: Try[], more: Partial<Snapshot> = {}, status: CoreStatus = "connected") {
	const html = renderToStaticMarkup(
		<Mira
			status={status}
			snapshot={{
				tries,
				queue: [],
				outside: [],
				projects: projectsOf(tries),
				unread: [],
				github: githubAt(30),
				factoryOn: true,
				backlogs: [],
				problems: [],
				...more,
			}}
			now={Date.parse(at(30))}
		/>,
	);

	return { html, text: html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ") };
}

describe("Home", () => {
	// A target on a link hands its click to the shell plugin, which may not open it: nothing would happen.
	it("leaves opening its links to the page's <base>", () => {
		const { html } = screen([aTry({ pullRequest: 8 })]);

		expect(html).toContain("<a ");
		expect(html).not.toContain("target=");
		expect(readFileSync("index.html", "utf8")).toContain('<base target="_blank" />');
	});

	it("shows running tasks, and links to GitHub", () => {
		const { html, text } = screen([aTry({ steps: [step("triage", 29)] })]);

		expect(text).toContain("Running 1 Issue #7");
		expect(html).toContain('href="https://github.com/acme/shop/issues/7"');
	});

	it("says how many tries of a high limit started, without a mark for each", () => {
		const { html, text } = screen([
			aTry({ startedAt: at(0), dailyLimits: { usd: 25_000, tries: 100_000 } }),
		]);

		expect(text).toContain("$0.00 of $25,000 Tries today 1 of 100,000");
		expect(html.length).toBeLessThan(100_000);
	});

	it("has a screen reader say what needs you when it changes", () => {
		const { html } = screen([aTry({ state: "review", needsYou: true, pullRequest: 8 })]);

		expect(html).toMatch(/<h1[^>]* aria-live="polite" aria-atomic="true">.*?thing needs you<\/h1>/);
	});

	it("shows the model and the skills of a running task", () => {
		const steps = [step("implement", 29, { model: "claude-opus-5-5", skills: ["tdd"] })];

		expect(screen([aTry({ steps })]).text).toMatch(
			/Implement on claude-opus-5-5 .*Skills the agent opened: tdd/,
		);
	});

	it("shows a project without tasks, in its own colour, and says there is none yet", () => {
		const { html, text } = screen([], { projects: ["acme/notes"] });

		expect(html).toMatch(/aria-label="notes".*?var\(--project-1\)/);
		expect(text).toContain("All clear Nothing needs you. No task yet");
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

		expect(text).toContain("Home 1 waiting");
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

	it("lists the last 10 finished tasks, the latest end first, whatever the day", () => {
		const done = (issue: number, end: number) =>
			aTry({
				id: `${issue}`,
				issue: `${issue}`,
				title: `Task ${issue}.`,
				state: "merged",
				startedAt: at(-3 * 24 * 60),
				endedAt: at(end),
			});
		const older = Array.from({ length: 10 }, (_, index) => done(index + 10, -60 * (index + 24)));
		const { html } = screen([...older.reverse(), done(2, 5), done(3, 9)]);
		const list = html.slice(html.indexOf("Recently finished"), html.indexOf('aria-label="Opened'));

		expect(list.match(/Task \d+\./g)?.slice(0, 3)).toEqual(["Task 3.", "Task 2.", "Task 10."]);
		expect(list.match(/Task \d+\./g)).toHaveLength(10);
	});

	it("ranks a finished task by when its pull request was merged", () => {
		const { text } = screen([
			aTry({ title: "A", state: "merged", endedAt: at(1), decidedAt: at(20) }),
			aTry({ id: "b", issue: "8", title: "B", state: "merged", endedAt: at(10) }),
		]);

		expect(text).toMatch(/Recently finished 2 A Merged, shop 10m B Merged, shop 20m/);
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

		expect(text).toContain("Running 1 ");
		expect(text).toContain("Cost $2.00 so far over 2 tries");
		expect(text).not.toContain("Recently finished");
	});

	it("shows a finished task the factory starts again only in Up next", () => {
		const { text } = screen([aTry({ state: "stopped", endedAt: at(5) })], {
			queue: [{ project: "acme/shop", issue: "7", title: "Sort notes" }],
		});

		expect(text).toContain("Up next 1 Sort notes");
		expect(text).not.toContain("Recently finished");
	});

	it("asks you to start the factory again for an interrupted task, with the command to copy", () => {
		const { text } = screen([
			aTry({ state: "interrupted", needsYou: true, steps: [step("implement", 20)] }),
		]);

		expect(text).toMatch(
			/1 thing needs you Waiting for up to 10m Issue #7 shop Interrupted for 10m/,
		);
		expect(text).toMatch(/Start the factory again to go on: factory dev Copy/);
	});

	it("says when a log can't be read, and when the core is gone, without hiding the tasks", () => {
		const { text } = screen(
			[aTry()],
			{ problems: ["The log of try b can't be opened"] },
			"disconnected",
		);

		expect(text).toContain("The log of try b can&#x27;t be opened");
		expect(text).toContain("This screen may be out of date");
		expect(text).toContain("Running 1 ");
	});

	it("says what to do when the core stopped for good", () => {
		expect(screen([aTry()], {}, "stopped").text).toContain("Quit Mira and open it again");
	});

	it("names a task by its issue's title, and by its number while the title is unknown", () => {
		const { text } = screen([
			aTry({ id: "a", title: "Remember the currency" }),
			aTry({ id: "b", issue: "8" }),
		]);

		expect(text).toMatch(/Running 2 Remember the currency .* Issue #8 /);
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

		expect(text).toMatch(/2 things need you Waiting for up to 25m Sync notes shop Needs an answer/);
		expect(text).toMatch(/for 25m Issue #7 shop PR to review for 10m/);
		// Their two rows, and the first one opened beside them.
		expect(html.match(/data-solid="true"/g)).toHaveLength(3);
	});

	it("shows a draft as running until its CI ends, then counts your wait from when it was ready", () => {
		const ended = { pullRequest: 8, endedAt: at(10) };
		const inCi = screen([aTry({ ...ended, state: "ci" })]).text;

		expect(inCi).toMatch(/All clear Nothing needs you\. Running 1 Issue #7 Waiting for CI/);

		const isReady = { ...ended, state: "review" as const, readyAt: at(25), needsYou: true };

		expect(screen([aTry(isReady)]).text).toContain("PR to review for 5m");
	});

	it("asks you to fix a draft whose CI failed, since it failed", () => {
		const failed = aTry({
			state: "ci_failed",
			pullRequest: 8,
			endedAt: at(10),
			ciFailedAt: at(25),
			needsYou: true,
		});

		expect(screen([failed]).text).toContain("CI failed for 5m");
	});

	it("shows your own pull request ready for review among what waits, by how long it waited", () => {
		const failed = aTry({ state: "failed", needsYou: true, endedAt: at(20) });
		const { html, text } = screen([failed], { outside: [outsideWork()] });

		expect(text).toMatch(
			/2 things need you Waiting for up to 20m Add shortcuts shop PR to review Outside the factory \+113 −150 113 lines added, 150 removed for 20m Issue #7/,
		);
		expect(text).toContain("Home 2 waiting");
		expect(html).toContain('aria-label="shop, 2 waiting"');
		expect(html).toContain('href="https://github.com/acme/shop/pull/44"');
		expect(html).toContain('href="https://github.com/acme/shop/issues/41"');
		expect(text).toContain("Review PR #44");
	});

	it.each([
		{ state: "conflict", ci: "passed", said: "Has a conflict Outside the factory" },
		{ state: "ci_failed", ci: "failed", said: "CI failed Outside the factory" },
		{ state: "changes_requested", ci: null, said: "Changes requested Outside the factory" },
	] as const)("says what a pull request in $state needs", ({ state, ci, said }) => {
		const task = aTry({ state, needsYou: true, pullRequest: 8, endedAt: at(20) });
		const { text } = screen([task], { outside: [outsideWork({ state, ci })] });

		expect(text).toContain("2 things need you");
		expect(text).toContain(
			`Add shortcuts shop ${said} +113 −150 113 lines added, 150 removed for 20m`,
		);
		expect(text).toMatch(new RegExp(`Issue #7 shop ${said.split(" Outside")[0]} for 10m`));
		expect(text).toContain("Open PR #44");
	});

	it("shows the size of a task's open pull request, waiting or running, and nothing without one", () => {
		const lines = { added: 1, removed: 0 };
		const ended = { pullRequest: 8, endedAt: at(10), lines };
		const size = "+1 −0 1 line added, 0 removed";

		expect(screen([aTry({ ...ended, state: "review", needsYou: true })]).text).toContain(
			`PR to review ${size} for 20m`,
		);
		expect(screen([aTry({ ...ended, state: "ci" })]).text).toContain(
			`Waiting for CI, shop ${size} 30m`,
		);
		expect(screen([aTry({ state: "failed", needsYou: true })]).text).not.toContain("removed");
	});

	it("shows your pull request as running while it waits for CI", () => {
		const { text } = screen([], { outside: [outsideWork({ state: "ci", ci: "running" })] });

		expect(text).toMatch(/All clear Nothing needs you\. Running 1 Add shortcuts Waiting for CI/);
	});

	it("shows your own draft as running, even when its CI failed", () => {
		const { text } = screen([], {
			projects: ["acme/shop"],
			outside: [outsideWork({ state: "draft", ci: "failed", issues: [] })],
		});

		expect(text).toMatch(
			/All clear Nothing needs you\. Running 1 Add shortcuts Draft PR, CI failed, Outside the factory, shop \+113 −150 113 lines added, 150 removed 20m/,
		);
		expect(text).toContain("Open PR #44");
		expect(text).not.toContain("Issue #");
		expect(text).not.toContain("1 waiting");
	});

	it("lists the issues that start next", () => {
		const queue = [{ project: "acme/notes", issue: "38", title: "Sort notes by last edit" }];
		const { text } = screen([aTry()], { queue });

		expect(text).toMatch(/Up next 1 Sort notes by last edit/);
	});

	it("says when an issue up next already has a pull request of yours, with a link", () => {
		const queue = [
			{ project: "acme/shop", issue: "41", title: "Shortcuts" },
			{ project: "acme/notes", issue: "41", title: "Sort notes" },
		];
		// Its earlier try opens in place of the issue.
		const stopped = aTry({ issue: "41", state: "stopped", endedAt: at(5) });
		const outside = [outsideWork({ state: "draft", issues: ["40", "41"] })];

		for (const tries of [[], [stopped]]) {
			const { html, text } = screen(tries, { queue, outside: [] });

			expect(text).not.toContain("Has PR");
			expect(html).not.toContain("/pull/44");
		}

		const { text } = screen([stopped], { queue, outside });

		expect(text).toMatch(/Up next 2 Shortcuts shop Has PR #44 Sort notes notes /);
		expect(text.match(/Has PR/g)).toHaveLength(1);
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

	const clock = (minute: number) =>
		new Date(at(minute)).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

	it("changes nothing on screen for a silence shorter than 2 minutes", () => {
		const problem = {
			kind: "signed_out",
			text: "The gh command is signed out.",
			command: "gh auth login",
		} as const;
		const { text } = screen([aTry()], { github: githubAt(29, { problem }) });

		expect(text).toContain("All clear Nothing needs you.");
		expect(text).toContain(`GitHub checked ${clock(29)}`);
		expect(text).not.toContain("Can&#x27;t check GitHub");
	});

	it("says it can't check GitHub after 2 minutes, not that all is clear", () => {
		const { html, text } = screen([aTry()], { github: githubAt(28) });

		expect(text).toContain(`Can&#x27;t check GitHub Last checked ${clock(28)}`);
		expect(html).toMatch(/<button[^>]*data-tone="warn"/);
		expect(html).not.toMatch(/<header[^>]*data-tone="/);
		expect(text).not.toContain("All clear");
	});

	it("keeps the last known list, without its colour, while it can't check GitHub", () => {
		const { html, text } = screen(
			[aTry({ state: "review", needsYou: true, endedAt: at(5), pullRequest: 8 })],
			{ github: githubAt(20) },
		);

		expect(text).toMatch(
			/1 thing needs you Can&#x27;t check GitHub\. Last checked \S+ Issue #7 shop PR to review/,
		);
		expect(html).not.toMatch(/<header[^>]*data-tone="/);
	});

	it("folds what needs nothing from you, unless nothing waits or the factory is off", () => {
		const queue = [{ project: "acme/notes", issue: "38", title: "Sort notes" }];
		const merged = aTry({ state: "merged", endedAt: at(5) });
		const waits = aTry({ id: "b", issue: "8", state: "failed", needsYou: true, endedAt: at(9) });
		const openGroups = (tries: Try[], factoryOn: boolean) =>
			[
				...screen(tries, { queue, factoryOn }).html.matchAll(
					/<details[^>]*?( open="")?><summary[^>]*>([^<]+)/g,
				),
			]
				.filter(([, open]) => open)
				.map(([, , name]) => name?.trim());

		expect(openGroups([merged, waits], true)).toEqual([]);
		expect(openGroups([merged, waits], false)).toEqual(["Up next"]);
		expect(openGroups([merged], true)).toEqual(["Up next", "Recently finished"]);
	});

	it("does not say all is clear before GitHub's first answer", () => {
		const { text } = screen([aTry()], { github: githubAt(29, { answeredAt: null }) });

		expect(text).toContain("Checking GitHub… What needs you");
		expect(text).not.toContain("All clear");
	});

	it("shows words from a log as text, never as markup", () => {
		const lastAction = { at: at(29), tool: "Bash", summary: "<img src=x onerror=alert(1)>" };
		const { html } = screen([aTry({ steps: [step("implement", 1, { lastAction })] })]);

		expect(html).not.toContain("<img src=x");
	});
});
