import type { QueuedIssue, Snapshot, Try } from "@mira/contract/api";
import { describe, expect, it } from "vite-plus/test";
import { createStuckAlerts } from "./stuck.ts";
import { at, aTry, githubAt, step } from "./test-tries.ts";

const issue = (more: Partial<QueuedIssue> = {}): QueuedIssue => ({
	project: "acme/shop",
	issue: "9",
	title: "Sort notes",
	...more,
});

type Facts = Pick<Snapshot, "tries" | "queue" | "factoryOn" | "github">;

const facts = (more: Partial<Facts> = {}): Facts => ({
	tries: [],
	queue: [],
	factoryOn: true,
	github: githubAt(0),
	...more,
});

// Checks as Mira does while it is open, only every half minute.
function open() {
	const notes: string[] = [];
	const extras: unknown[] = [];
	const check = createStuckAlerts(({ title, body, extra }) => {
		notes.push(`${title}: ${body}`);
		extras.push(extra);
	});

	function during(from: number, to: number, snapshot: Facts, hidden: string[] = []) {
		for (let minute = from; minute <= to; minute += 0.5) {
			check(snapshot, hidden, Date.parse(at(0)) + minute * 60_000);
		}
	}

	return { during, notes, extras };
}

describe("a factory that is off", () => {
	const off = facts({ factoryOn: false, queue: [issue(), issue({ issue: "10" })] });
	const isOff = "The factory is off: 2 issues wait in Up next";

	it("is told once after 10 minutes, and again after it ran", () => {
		const { during, notes, extras } = open();

		during(0, 1, facts());
		during(1.5, 11, off);

		expect(notes).toEqual([]);

		during(11.5, 30, off);

		expect(notes).toEqual([isOff]);
		expect(extras).toEqual([undefined]);

		during(30.5, 31, facts());
		during(31.5, 45, off);

		expect(notes).toEqual([isOff, isOff]);
	});

	it("is not told for a short restart, or while nothing is in Up next", () => {
		const { during, notes } = open();

		during(0, 1, facts());
		during(1.5, 9, off);
		during(9.5, 10, facts({ queue: off.queue }));
		during(10.5, 19, off);
		during(19.5, 40, { ...off, queue: [] });

		expect(notes).toEqual([]);
	});

	it("is not told when it was so before Mira opened, also if GitHub answers later", () => {
		const { during, notes } = open();
		const unanswered = githubAt(0, { answeredAt: null });

		during(0, 2, { ...off, queue: [], github: unanswered });
		during(2.5, 30, off);

		expect(notes).toEqual([]);
	});

	it("is not told again when the core restarts and GitHub has to answer anew", () => {
		const { during, notes } = open();

		during(0, 1, facts());
		during(1.5, 12, off);
		during(12.5, 13, { ...off, queue: [], github: githubAt(0, { answeredAt: null }) });
		during(13.5, 30, off);

		expect(notes).toEqual([isOff]);
	});

	it("is left to the notification about the task it interrupted", () => {
		const { during, notes } = open();
		const interrupted = aTry({ state: "interrupted", needsYou: true });

		during(0, 1, facts({ tries: [aTry({ steps: [step("implement", 0)] })] }));
		during(1.5, 5, { ...off, tries: [interrupted] });
		// You closed its issue.
		during(5.5, 30, { ...off, tries: [{ ...interrupted, needsYou: false }] });

		expect(notes).toEqual([]);
	});

	it("is told though a task was interrupted long before", () => {
		const { during, notes } = open();
		const tries = [aTry({ state: "interrupted", needsYou: true })];

		during(0, 1, facts({ tries }));
		during(1.5, 12, { ...off, tries });

		expect(notes).toEqual([isOff]);
	});

	it("counts only what waits in the projects you follow", () => {
		const { during, notes } = open();
		const queue = [issue(), issue({ project: "acme/web" })];

		during(0, 1, facts(), ["acme/web"]);
		during(1.5, 12, { ...off, queue }, ["acme/web"]);

		expect(notes).toEqual(["The factory is off: 1 issue waits in Up next"]);
	});
});

describe("a silent agent", () => {
	const acted = (minute: number, more: Partial<Try> = {}) => {
		const lastAction = { at: at(minute), tool: "Bash", summary: "bun test" };

		return aTry({ title: "Sort", steps: [step("implement", 0, { lastAction })], ...more });
	};

	const silent = "An agent has been silent for 15m: Sort, in shop";

	it("is told once after 15 minutes, and again after a sign of life", () => {
		const { during, notes, extras } = open();

		during(0, 16.5, facts({ tries: [acted(2)] }));

		expect(notes).toEqual([]);

		during(17, 40, facts({ tries: [acted(2)] }));

		expect(notes).toEqual([silent]);
		expect(extras).toEqual([{ key: "acme/shop#7", project: "acme/shop", title: "Sort" }]);

		during(40.5, 60, facts({ tries: [acted(40)] }));

		expect(notes).toEqual([silent, silent]);
	});

	it("is told if it was silent for less when Mira opened, and not if for longer", () => {
		const { during, notes } = open();
		const later = acted(10, { id: "b", issue: "8", title: "Print" });

		during(20, 40, facts({ tries: [acted(2), later] }));

		expect(notes).toEqual(["An agent has been silent for 15m: Print, in shop"]);
	});

	it("is not one that the usage limit paused, even if only another task's log says so", () => {
		const { during, notes } = open();
		const paused = acted(2, { id: "b", state: "paused", pausedUntil: at(60) });

		during(0, 60, facts({ tries: [acted(2), paused] }));
		// Both go on, but only one said so yet.
		during(60.5, 61, facts({ tries: [acted(2), acted(60, { id: "b" })] }));

		expect(notes).toEqual([]);
	});

	it("is not one whose silence is the Mac's sleep", () => {
		const { during, notes } = open();

		during(0, 5, facts({ tries: [acted(2)] }));
		during(300, 314, facts({ tries: [acted(2)] }));

		expect(notes).toEqual([]);

		during(314.5, 316, facts({ tries: [acted(2)] }));

		expect(notes).toEqual([silent]);
	});

	it("is not told in a hidden project, also once you show it again", () => {
		const { during, notes } = open();
		const snapshot = facts({ tries: [acted(2)] });

		during(0, 20, snapshot, ["acme/shop"]);
		during(20.5, 40, snapshot);

		expect(notes).toEqual([]);
	});
});

describe("a daily limit", () => {
	const spent = (costUsd: number, more: Partial<Try> = {}) =>
		aTry({
			state: "merged",
			endedAt: at(5),
			dailyLimits: { usd: 30, tries: 10 },
			steps: [step("implement", 0, { endedAt: at(5), costUsd })],
			...more,
		});

	it("is told once when spending reaches it and issues wait", () => {
		const { during, notes } = open();

		during(5, 6, facts({ tries: [spent(29)], queue: [issue()] }));
		during(6.5, 7, facts({ tries: [spent(30)] }));

		expect(notes).toEqual([]);

		during(7.5, 9, facts({ tries: [spent(30)], queue: [issue()] }));

		expect(notes).toEqual([
			"The day's spending reached the $30.00 limit: 1 issue waits in Up next, in shop",
		]);
	});

	it("is each project's own, over what all projects used, and one notification if they share it", () => {
		const { during, notes } = open();
		const limits = (tries: number) => ({ dailyLimits: { usd: 30, tries } });
		const tries = [
			spent(1, limits(3)),
			spent(1, { id: "b", project: "acme/web", ...limits(3) }),
			spent(1, { id: "c", project: "acme/notes", ...limits(4) }),
		];
		const queue = ["acme/shop", "acme/web", "acme/notes"].map((project) => issue({ project }));

		during(5, 6, facts({ queue, tries: tries.slice(0, 2) }));
		during(6.5, 8, facts({ queue, tries }));

		expect(notes).toEqual([
			"The day's tries reached the limit of 3: 2 issues wait in Up next, in shop, web",
		]);
	});

	it("is not told when it was reached before Mira opened, or for a hidden project", () => {
		const reached = facts({ tries: [spent(31)], queue: [issue()] });
		const first = open();
		const second = open();

		first.during(5, 9, reached);
		second.during(5, 6, facts(), ["acme/shop"]);
		second.during(6.5, 9, reached, ["acme/shop"]);

		expect([...first.notes, ...second.notes]).toEqual([]);
	});
});
