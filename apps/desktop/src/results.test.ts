import type { Try } from "@mira/contract/api";
import { periodsOf } from "@mira/core/periods";
import { type Measure, resultsOf } from "@mira/core/results";
import { tasksOf } from "@mira/core/tasks";
import { describe, expect, it } from "vite-plus/test";
import { at, aTry, passed, step, withQa } from "./test-tries.ts";

const DAY = 24 * 60;
const now = Date.parse(at(30));

const results = (...tries: Try[]) => resultsOf(tasksOf(tries), now);
const issuesOf = ({ counted }: Measure) => counted.map(({ task }) => task.issue);

// Merged an hour after it was ready, unless said otherwise.
const merged = (issue: string, more: Partial<Try> = {}) =>
	aTry({
		id: `merged-${issue}`,
		issue,
		state: "merged",
		pullRequest: Number(issue) + 100,
		startedAt: at(-200),
		endedAt: at(-100),
		readyAt: at(-90),
		decidedAt: at(-30),
		...more,
	});

const failed = (issue: string, more: Partial<Try> = {}) =>
	aTry({
		id: `failed-${issue}`,
		issue,
		state: "failed",
		startedAt: at(-400),
		endedAt: at(-300),
		...more,
	});

describe("the two periods", () => {
	it("are 14 days that end tonight, and the 14 before, without a gap", () => {
		const { current, before } = periodsOf(now);

		expect(new Date(current.to).toDateString()).toBe(new Date(now + DAY * 60_000).toDateString());
		expect(before.to).toBe(current.from);
		expect(Math.round((current.to - current.from) / DAY / 60_000)).toBe(14);
		expect(Math.round((before.to - before.from) / DAY / 60_000)).toBe(14);
	});

	it("each count their own tasks", () => {
		const old = {
			startedAt: at(-20 * DAY),
			endedAt: at(-20 * DAY + 5),
			decidedAt: at(-20 * DAY + 9),
		};
		const { current, before } = results(merged("1", { ...old, readyAt: null }), merged("2"));

		expect(issuesOf(current.mergedInOneTry)).toEqual(["2"]);
		expect(issuesOf(before.mergedInOneTry)).toEqual(["1"]);
	});
});

describe("the cost per merged task", () => {
	it("divides all spending by the merged tasks, failed tries and other tasks included", () => {
		const { current } = results(
			failed("1", { steps: [passed("implement", -400, -300, 3, "end")] }),
			failed("9", { steps: [passed("implement", -400, -300, 1, "end")] }),
			merged("1", { steps: [passed("implement", -200, -100, 2, "end")] }),
			merged("2", { steps: [passed("implement", -200, -100, 4, "end")] }),
		);

		expect(current.costPerMerged.value).toBe(5);
		expect(current.costPerMerged.counted.map(({ issue }) => issue)).toEqual(["1", "2"]);
	});

	it("counts the steps whose cost was never logged", () => {
		const { current } = results(merged("1", { steps: [step("review", -200)] }));

		expect(current.costPerMerged.spent).toMatchObject({ usd: 0, unknown: 1 });
	});
});

describe("the tasks merged in one try", () => {
	it("leave out those with a failed try or a change round before the merge", () => {
		const round = merged("3", { id: "round", startedAt: at(-80), endedAt: at(-70) });
		const { current } = results(failed("1"), merged("1"), merged("2"), merged("3"), round);

		expect(current.mergedInOneTry.value).toBeCloseTo(1 / 3);
	});

	it("ignore a try the factory refused, and one after the merge", () => {
		const refused = failed("1", { state: "handed_back", endedAt: at(-400) });
		const { current } = results(
			refused,
			merged("1"),
			failed("1", { startedAt: at(0), endedAt: at(5) }),
		);

		expect(current.mergedInOneTry.value).toBe(1);
	});
});

describe("the tasks that stopped to ask you", () => {
	it("are those with a question in any try, but not a split", () => {
		const parts = [{ issue: "8", title: null, isClosed: false }];
		const { current } = results(
			failed("1", { state: "needs_info" }),
			failed("2", { state: "needs_info", splitInto: parts }),
			failed("3", { state: "split", splitInto: parts }),
			merged("1"),
			merged("4"),
		);

		expect(current.stoppedToAsk.value).toBe(1 / 4);
	});

	it("do not count a task that was only refused as started", () => {
		const { current } = results(failed("1", { state: "handed_back", endedAt: at(-400) }));

		expect(current.stoppedToAsk).toEqual({ value: null, counted: [] });
	});
});

describe("the tasks sent back", () => {
	it("are out of those that reached review, each counted once", () => {
		const back = passed("review", -190, -180, 1, "implement");
		const { current } = results(
			merged("1", { steps: [back, back, passed("review", -150, -140, 1, "pr")] }),
			merged("2", { steps: [passed("review", -190, -180, 1, "pr")] }),
			failed("3", { steps: [passed("triage", -400, -390, 1, "implement")] }),
		);

		expect(current.sentBack.value).toBe(1 / 2);
	});

	it("are those that any stage of their Blueprint sent back", () => {
		const back = passed("qa", -190, -180, 1, "implement");
		const { current } = results(
			merged("1", { blueprint: withQa, steps: [back] }),
			merged("2", { blueprint: withQa, steps: [passed("qa", -190, -180, 1, "review")] }),
			failed("3", { blueprint: withQa, steps: [passed("implement", -400, -390, 1, "qa")] }),
		);

		expect(issuesOf(current.sentBack)).toEqual(["1", "2"]);
		expect(current.sentBack.value).toBe(1 / 2);
	});
});

describe("your time to decide", () => {
	const minutes = (value: number | null) => (value === null ? null : value / 60_000);

	it("is the median from ready to merged or closed", () => {
		const { current } = results(
			merged("1"),
			merged("2", { state: "closed", decidedAt: at(-80) }),
			merged("3", { decidedAt: at(10) }),
		);

		expect(minutes(current.timeToDecide.value)).toBe(60);
		expect(
			minutes(results(merged("1"), merged("3", { decidedAt: at(10) })).current.timeToDecide.value),
		).toBe(80);
	});

	it("starts at the end of the first try for a pull request opened ready, whatever came after", () => {
		const round = merged("1", { id: "round", readyAt: null, startedAt: at(-60), endedAt: at(-50) });
		const { current } = results(merged("1", { readyAt: null }), round);

		expect(minutes(current.timeToDecide.value)).toBe(70);
	});

	it("leaves out a task whose log does not say when it was ready", () => {
		const { current } = results(merged("1", { readyAt: null, endedAt: null }));

		expect(current.timeToDecide).toEqual({ value: null, counted: [] });
	});
});
