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

		expect(costs()).toContain("Tasks appear here once the factory starts them");
	});
});
