// @vitest-environment happy-dom
import type { Try } from "@mira/contract/api";
import { tasksOf } from "@mira/core/tasks";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { History } from "./history.tsx";
import { at, passed, step, aTry } from "./test-tries.ts";

const DAY = 24 * 60;

let root: Root;

beforeEach(() => {
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
	vi.unstubAllGlobals();
});

function show(tries: Try[]) {
	act(() =>
		root.render(
			<History
				core={undefined}
				tries={tries}
				tasks={tasksOf(tries)}
				colours={new Map()}
				now={Date.parse(at(30))}
			/>,
		),
	);
}

function press(title: string) {
	const row = [...document.querySelectorAll("button")].find((button) =>
		button.textContent.includes(title),
	);

	expect(row, title).toBeDefined();
	act(() => row?.click());
}

const textOf = (selector: string) =>
	(document.querySelector(selector)?.innerHTML ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const list = () => textOf('[aria-label="Tasks"]');
const costs = () => textOf('[aria-label="Costs"]');
const days = () =>
	[...document.querySelectorAll('[role="img"]')].map((day) => day.getAttribute("aria-label"));

const old = aTry({
	id: "old",
	issue: "1",
	title: "Export notes",
	project: "acme/notes",
	state: "merged",
	startedAt: at(-2 * DAY),
	endedAt: at(-2 * DAY + 9),
	steps: [
		passed("implement", -2 * DAY, -2 * DAY + 8, 2, "review"),
		passed("review", -2 * DAY + 8, -2 * DAY + 9, 0.5, "end"),
	],
});

const recent = aTry({
	id: "recent",
	issue: "2",
	title: "Sort notes",
	state: "review",
	needsYou: true,
	endedAt: at(5),
	steps: [passed("implement", 0, 5, 4, "end")],
});

describe("History's list", () => {
	it("starts with the costs, then the tasks by day, newest first", () => {
		show([old, recent]);

		expect(list()).toMatch(
			/History Costs in the last 14 days \$6\.50 .*Today 1 Sort notes shop PR to review .*13 January 1 Export notes Merged, notes/,
		);
	});

	it("shows an issue once, on the day of its latest try", () => {
		show([old, { ...recent, issue: old.issue, project: old.project }]);

		expect(list()).toContain("Today 1 Sort notes");
		expect(list()).not.toContain("13 January");
	});

	it("opens the costs first, then the task you choose, and the costs again when it leaves", () => {
		show([old, recent]);

		expect(costs()).toContain("Spent in the last 14 days $6.50");

		press("Export notes");

		expect(document.querySelector('[aria-label="Opened task"] h1')?.textContent).toBe(
			"Export notes",
		);

		show([recent]);

		expect(costs()).toContain("$4.00");
	});
});

describe("History's filters", () => {
	const failed = aTry({ id: "failed", issue: "3", title: "Print notes", state: "failed" });
	const filters = () => [...document.querySelectorAll<HTMLElement>('[role="radio"]')];
	const checked = () =>
		[...document.querySelectorAll('[role="radio"][aria-checked="true"]')].map(
			({ textContent }) => textContent,
		);
	const opened = () => document.querySelector('[aria-label="Opened task"] h1')?.textContent;

	function type(key: string) {
		const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });

		act(() => void document.activeElement?.dispatchEvent(event));
	}

	it("show every task first, then only those that match, without the empty days", () => {
		show([old, recent, failed]);

		expect(checked()).toEqual(["All"]);

		press("Merged");

		expect(checked()).toEqual(["Merged"]);
		expect(list()).toContain("13 January 1 Export notes");
		expect(list()).not.toContain("Today");

		press("Waiting");

		expect(list()).toContain("Today 1 Sort notes");
		expect(list()).not.toContain("13 January");

		press("Failed");

		expect(list()).toContain("Today 1 Print notes");
	});

	it.each(["failed", "ci_failed", "interrupted", "stopped", "closed"] as const)(
		"count %s as failed, also while it waits for you",
		(state) => {
			show([{ ...recent, state }]);
			press("Failed");

			expect(list()).toContain("Sort notes");

			press("Waiting");

			expect(list()).toContain("Sort notes");
		},
	);

	it("say so when no task matches, and leave the costs alone", () => {
		show([recent]);

		const before = costs();

		press("Merged");

		expect(list()).toContain("No merged task");
		expect(list()).toContain("Costs in the last 14 days $4.00");
		expect(costs()).toBe(before);
	});

	it("keep the opened task while it matches, and go back to the costs when it does not", () => {
		show([old, recent]);
		press("Export notes");
		press("Merged");

		expect(opened()).toBe("Export notes");

		press("Waiting");

		expect(costs()).toContain("Spent in the last 14 days");
	});

	it("keep a task open when it stops matching while you read it", () => {
		show([recent]);
		press("Waiting");
		press("Sort notes");
		show([{ ...recent, state: "merged", needsYou: false }]);

		expect(opened()).toBe("Sort notes");
		expect(list()).toContain("No task waits for you");
	});

	it("change with the arrows, which then go through the matching tasks only", () => {
		show([old, recent]);
		act(() => filters()[0]?.focus());
		type("ArrowRight");

		expect(checked()).toEqual(["Merged"]);

		type("ArrowDown");

		expect(checked()).toEqual(["Waiting"]);
		expect(opened()).toBeUndefined();

		act(() => document.querySelector<HTMLElement>("[data-row]")?.focus());
		type("ArrowDown");
		type("ArrowDown");
		type("ArrowDown");

		expect(opened()).toBe("Sort notes");
	});
});

describe("the costs", () => {
	it("are the same numbers by day, by project, by step and as a table", () => {
		show([old, recent]);

		expect(days()).toHaveLength(14);
		expect(days().at(-1)).toBe("Today: $4.00, shop $4.00");
		expect(days().at(-3)).toMatch(/^Tue,? 13 January: \$2\.50, notes \$2\.50$/);
		expect(costs()).toMatch(/notes \$2\.50 .*shop \$4\.00 .*By step/);
		expect(costs()).toMatch(/By step Implement \$6\.00 Review \$0\.50/);
		expect(costs()).toMatch(/Day notes shop Total Today – \$4\.00 \$4\.00/);
	});

	it("say when a cost was never logged, wherever it adds up", () => {
		const cut = aTry({ id: "cut", issue: "3", state: "stopped", endedAt: at(9) });

		show([recent, { ...cut, steps: [step("review", 5)] }]);

		expect(costs()).toContain("$4.00 + unknown");
		expect(costs()).toContain("The cost of 1 step was never logged");
		expect(costs()).toMatch(/By step Implement \$4\.00 Review cost unknown/);
		expect(days().at(-1)).toBe("Today: $4.00 + unknown, shop $4.00 + unknown");
	});

	it("do not call the cost of a step that still runs unknown", () => {
		show([aTry({ steps: [passed("triage", 0, 1, 0.25, "implement"), step("implement", 1)] })]);

		expect(costs()).toContain("$0.25");
		expect(costs()).not.toContain("unknown");
	});

	it("still give the total since the first task when some of it is older", () => {
		const start = -20 * DAY;

		show([aTry({ id: "a", steps: [passed("implement", start, start + 1, 3, "end")] }), recent]);

		expect(costs()).toMatch(/last 14 days \$4\.00 \$7\.00 since the first task/);
	});

	it("say so when there is no task", () => {
		show([]);

		expect(list()).toContain("No task yet");
		expect(costs()).toContain("Tasks appear here once the factory starts them");
	});
});

describe("the results", () => {
	const results = () => textOf('[aria-label="Results"]');
	const merged = {
		...recent,
		id: "merged",
		issue: "4",
		title: "Print notes",
		state: "merged",
	} as const;

	it("show a dash when there is no task to count", () => {
		show([]);
		press("Results");

		expect(results()).toMatch(/Merged in one try 0 of 0 tasks merged –/);
		expect(results()).toMatch(/Your time to decide .* –/);
		expect(results()).not.toContain("0%");
	});

	it("say what each counts, and its change from the days before", () => {
		const before = {
			...old,
			startedAt: at(-20 * DAY),
			decidedAt: at(-20 * DAY + 60),
			steps: [passed("implement", -20 * DAY, -20 * DAY + 5, 9, "end")],
		};

		show([before, { ...merged, decidedAt: at(20) }]);
		press("Results");

		expect(results()).toMatch(
			/Cost per merged task 1 task merged\. .*: \$4\.00 \$4\.00 Better , was \$9\.00 over 1 task/,
		);
		expect(results()).toMatch(
			/Merged in one try 1 of 1 task merged 100% Same , was 100% over 1 task/,
		);
	});

	it("say when a cost was never logged, and then call no cost better or worse", () => {
		show([{ ...merged, decidedAt: at(20), steps: [...merged.steps, step("review", 5)] }]);
		press("Results");

		expect(results()).toContain("$4.00 + unknown");
		expect(results()).toContain("The cost of 1 step was never logged");
		expect(results()).not.toContain("Better");
	});

	it("open the list of their tasks, and a task from it", () => {
		show([old, { ...merged, decidedAt: at(20) }]);
		press("Results");

		const row = document.querySelector<HTMLElement>('[aria-label="Results"] details button');

		expect(row?.textContent).toContain("Print notes");

		act(() => row?.click());

		expect(document.querySelector('[aria-label="Opened task"] h1')?.textContent).toBe(
			"Print notes",
		);
	});
});
