import type { Try } from "@mira/contract/api";
import { describe, expect, it } from "vite-plus/test";
import { type Announced, createAlerts } from "./alerts.ts";
import { at, aTry, outsideWork } from "./test-tries.ts";

const waiting = (id: string, endedAt: string, more: Partial<Try> = {}) =>
	aTry({ id, state: "review", endedAt, needsYou: true, title: `Task ${id}`, ...more });

function open(minute: number) {
	const badges: number[] = [];
	const notes: string[] = [];
	const desktop = {
		setBadge: (count: number) => badges.push(count),
		notify: ({ title, body }: { title: string; body: string }) => notes.push(`${title}: ${body}`),
	};

	return { alert: createAlerts(desktop, Date.parse(at(minute))), badges, notes };
}

describe("alerts", () => {
	it("says which task or outside work each notification is about", () => {
		const about: Announced[] = [];
		const desktop = {
			setBadge: () => {},
			notify: ({ extra }: { extra: Announced }) => about.push(extra),
		};

		createAlerts(desktop, Date.parse(at(0)))([waiting("a", at(5))], [], [outsideWork()]);

		expect(about).toEqual([
			{ key: "acme/shop#7", project: "acme/shop", title: "Task a" },
			{ key: "acme/shop#44", project: "acme/shop", title: "Add shortcuts" },
		]);
	});

	it("announces a task once when it starts to wait, whatever changes after", () => {
		const { alert, notes } = open(0);

		alert([aTry({ id: "a" })]);
		alert([waiting("a", at(5))]);
		alert([waiting("a", at(5)), waiting("b", at(6), { state: "needs_info" })]);

		expect(notes).toEqual([
			"Review the pull request: Task a, in shop",
			"Answer the question on the issue: Task b, in shop",
		]);
	});

	it("announces a split only once the factory asks about it, however late", () => {
		const { alert, notes } = open(6);
		const split = aTry({ id: "a", state: "split", endedAt: at(3), title: "Task a" });
		const asks = waiting("a", at(3), { state: "needs_info" });

		// Before GitHub's first answer, a split is a guess.
		alert([split], ["acme/shop"]);
		alert([asks]);

		expect(notes).toEqual([]);

		alert([split]);
		alert([asks]);

		expect(notes).toEqual(["Answer the question on the issue: Task a, in shop"]);
	});

	it("announces a draft once it is ready, not when its try ends", () => {
		const { alert, notes } = open(0);
		const inCi = aTry({ id: "a", state: "ci", endedAt: at(5), title: "Task a" });
		const isReady = waiting("a", at(5), { readyAt: at(8) });

		alert([inCi]);

		expect(notes).toEqual([]);

		alert([isReady]);
		alert([isReady]);

		expect(notes).toEqual(["Review the pull request: Task a, in shop"]);
	});

	it("announces a draft that became ready since Mira opened, though its try ended before", () => {
		const { alert, notes } = open(6);

		alert([waiting("a", at(5), { readyAt: at(8) }), waiting("b", at(3), { readyAt: at(4) })]);

		expect(notes).toEqual(["Review the pull request: Task a, in shop"]);
	});

	it("announces a failed CI once, again for a later commit, then that the draft is ready", () => {
		const { alert, notes } = open(0);
		const failed = (minute: number) =>
			waiting("a", at(5), { state: "ci_failed", ciFailedAt: at(minute) });
		const ciFailed = "Fix the pull request: CI failed: Task a, in shop";

		alert([failed(8)]);
		alert([failed(8)]);

		expect(notes).toEqual([ciFailed]);

		alert([failed(12)]);
		alert([waiting("a", at(5), { readyAt: at(15) })]);

		expect(notes).toEqual([ciFailed, ciFailed, "Review the pull request: Task a, in shop"]);
	});

	it("announces a CI that failed since Mira opened, and not one from before", () => {
		const { alert, notes } = open(6);
		const failed = (id: string, minute: number) =>
			waiting(id, at(3), { state: "ci_failed", ciFailedAt: at(minute) });

		alert([failed("a", 8), failed("b", 4)]);

		expect(notes).toEqual(["Fix the pull request: CI failed: Task a, in shop"]);
	});

	const interrupted = (id: string) =>
		aTry({ id, state: "interrupted", needsYou: true, title: `Task ${id}` });
	const stopped = "The factory stopped during this task: Task a, in shop";

	it("announces an interrupted task once, though its last sign of life is older than Mira", () => {
		const { alert, badges, notes } = open(10);

		alert([aTry({ id: "a" })]);
		alert([interrupted("a")]);
		alert([interrupted("a")]);

		expect(notes).toEqual([stopped]);
		expect(badges).toEqual([0, 1, 1]);
	});

	it("counts what GitHub never confirmed, and announces it once GitHub did", () => {
		const { alert, badges, notes } = open(0);
		const handedBack = waiting("a", at(5), { state: "handed_back" });

		alert([interrupted("a")], ["acme/shop"]);
		alert([handedBack], ["acme/shop"]);

		expect(notes).toEqual([]);
		expect(badges).toEqual([1, 1]);

		alert([handedBack], []);
		alert([handedBack], []);

		expect(notes).toEqual([expect.stringContaining("Task a, in shop")]);
	});

	it("stays quiet when the factory hands an interrupted task back", () => {
		const { alert, badges, notes } = open(10);
		const handedBack = (id: string) => waiting(id, at(20), { state: "handed_back" });

		alert([aTry({ id: "a" }), interrupted("b")]);
		alert([interrupted("a"), interrupted("b")]);
		alert([handedBack("a"), handedBack("b")]);

		expect(notes).toEqual([stopped]);
		expect(badges).toEqual([1, 2, 2]);
	});

	it("stays quiet after a restart about what already waited, and still counts it", () => {
		const { alert, badges, notes } = open(10);

		alert([waiting("a", at(5)), waiting("b", at(6))]);

		expect(notes).toEqual([]);
		expect(badges).toEqual([2]);
	});

	it("announces a new try of an issue as well, and counts the issue once", () => {
		const { alert, badges, notes } = open(0);

		alert([waiting("a", at(5), { state: "failed" })]);
		alert([
			waiting("a", at(5), { state: "failed", needsYou: false }),
			waiting("b", at(9), { state: "failed" }),
		]);

		expect(notes).toHaveLength(2);
		expect(badges).toEqual([1, 1]);
	});

	it("counts and announces your own pull request once it is ready for review, and only once", () => {
		const { alert, badges, notes } = open(6);
		const draft = outsideWork({ state: "draft", since: at(7) });
		const ready = outsideWork({ since: at(8) });
		const older = outsideWork({ pullRequest: 40, since: at(5) });

		alert([], [], [draft]);
		alert([waiting("a", at(5))], [], [ready, older]);
		alert([], [], [{ ...ready, ci: "failed" }]);

		expect(badges).toEqual([0, 3, 1]);
		expect(notes).toEqual(["Review your pull request: Add shortcuts, in shop"]);
	});

	it("announces a pull request once its CI passed, though it was ready before Mira opened", () => {
		const { alert, badges, notes } = open(10);
		const inCi = aTry({ id: "a", state: "ci", endedAt: at(5), title: "Task a" });
		const work = outsideWork({ since: at(5) });

		alert([inCi], [], [{ ...work, state: "ci" }]);
		alert([waiting("a", at(5))], [], [work]);
		// A later commit.
		alert([inCi], [], [{ ...work, state: "ci" }]);
		alert([waiting("a", at(5))], [], [work]);

		expect(badges).toEqual([0, 2, 0, 2]);
		expect(notes).toEqual([
			"Review the pull request: Task a, in shop",
			"Review your pull request: Add shortcuts, in shop",
		]);
	});

	it("announces a conflict and each new CI failure that only GitHub knows", () => {
		const { alert, notes } = open(10);
		const states = ["review", "conflict", "ci_failed", "ci_failed", "ci", "ci_failed"] as const;

		for (const state of states) {
			const needsYou = state !== "ci";

			alert([waiting("a", at(5), { state, needsYou })], [], [outsideWork({ state, since: at(5) })]);
		}

		const conflict = "Fix the pull request: it has a conflict";
		const ciFailed = "Fix the pull request: CI failed";

		expect(notes).toEqual(
			[conflict, ciFailed, ciFailed].flatMap((ask) => [
				`${ask}: Task a, in shop`,
				`${ask}: Add shortcuts, in shop`,
			]),
		);
	});

	it("takes the count down once you have acted", () => {
		const { alert, badges } = open(0);

		alert([waiting("a", at(5))]);
		alert([waiting("a", at(5), { needsYou: false, state: "merged" })]);

		expect(badges).toEqual([1, 0]);
	});

	it("neither counts nor announces what waits in a hidden project, also once you show it again", () => {
		const { alert, badges, notes } = open(0);
		const tries = [waiting("a", at(5)), waiting("b", at(5), { project: "acme/web" })];
		const outside = [outsideWork({ project: "acme/web" })];

		alert(tries, [], outside, ["acme/web"]);
		alert(tries, [], outside, []);

		expect(badges).toEqual([1, 3]);
		expect(notes).toEqual(["Review the pull request: Task a, in shop"]);
	});

	it("does not count what is snoozed, and announces it once more when it wakes", () => {
		const { alert, badges, notes } = open(6);
		const tries = [waiting("a", at(5))];
		const outside = [outsideWork({ since: at(5) })];
		const keys = new Set(["acme/shop#7", "acme/shop#44"]);
		const none = new Set<string>();

		alert(tries, [], outside, [], { asleep: keys, woken: none });

		expect(badges).toEqual([0]);
		expect(notes).toEqual([]);

		alert(tries, [], outside, [], { asleep: none, woken: keys });
		alert(tries, [], outside, [], { asleep: none, woken: none });

		expect(badges).toEqual([0, 2, 2]);
		expect(notes).toEqual([
			"Review the pull request: Task a, in shop",
			"Review your pull request: Add shortcuts, in shop",
		]);
	});
});
