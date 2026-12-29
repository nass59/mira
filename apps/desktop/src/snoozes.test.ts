import { describe, expect, it } from "vite-plus/test";
import {
	askOf,
	asleepOf,
	nextMonday,
	outsideAskOf,
	readSnoozes,
	settle,
	type Snooze,
	tomorrow,
	untilText,
	writeSnoozes,
} from "./snoozes.ts";
import { at, aTry, githubAt, outsideWork } from "./test-tries.ts";

const minute = (of: number) => Date.parse(at(of));
const review = aTry({ state: "review", needsYou: true, endedAt: at(5) });
const KEY = "acme/shop#7";
const snoozed = (more: Partial<Snooze> = {}): Snooze => ({
	key: KEY,
	until: minute(30),
	ask: askOf(review),
	...more,
});
const seen = (tries = [review], outside = [outsideWork()], github = githubAt(20)) => ({
	tries,
	outside,
	github,
});

describe("a snooze", () => {
	it("goes on while the same is asked and its time is not over", () => {
		const snooze = snoozed();

		expect(settle([snooze], seen(), minute(29))).toEqual({ kept: [snooze], woken: new Set() });
		expect(asleepOf([snooze], minute(29))).toEqual(new Set([KEY]));
	});

	it("wakes what it is about once its time is over", () => {
		expect(settle([snoozed()], seen(), minute(30))).toEqual({ kept: [], woken: new Set([KEY]) });
		expect(asleepOf([snoozed()], minute(30))).toEqual(new Set());
	});

	it.each([
		{ why: "CI fails", latest: { ...review, state: "ci_failed" as const } },
		{ why: "CI runs again", latest: { ...review, state: "ci" as const, needsYou: false } },
		{ why: "a new try asks the same", latest: { ...review, id: "try-b" } },
		{ why: "it was merged", latest: { ...review, state: "merged" as const, needsYou: false } },
	])("ends early, as the change is its own news, when $why", ({ latest }) => {
		const { kept, woken } = settle([snoozed({ until: null })], seen([latest]), minute(10));

		expect(kept).toEqual([]);
		expect(woken.size).toBe(0);
	});

	it("covers outside work, until it is closed", () => {
		const work = outsideWork();
		const snooze = snoozed({ key: "acme/shop#44", ask: outsideAskOf(work) });

		expect(settle([snooze], seen(), minute(10)).kept).toEqual([snooze]);
		expect(settle([snooze], seen([review], []), minute(10)).kept).toEqual([]);
	});

	it("stays until GitHub answers, even past its time, as what waits is a guess before", () => {
		const unanswered = githubAt(20, { answeredAt: null, unanswered: ["acme/shop"] });
		const both = [snoozed(), snoozed({ key: "acme/web#44" })];

		expect(settle(both, seen([], [], unanswered), minute(40))).toEqual({
			kept: both,
			woken: new Set(),
		});
	});

	it("is stored as its key, its end and what was asked, and skips a line it can't read", () => {
		const both = [snoozed(), snoozed({ key: "acme/shop#44", until: null })];
		const stored = writeSnoozes(both);

		expect(stored).toBe(`${KEY} ${minute(30)} try-a review\nacme/shop#44 never try-a review`);
		expect(readSnoozes(`nonsense\n${stored}`)).toEqual(both);
	});
});

describe("the end of a snooze", () => {
	const wednesday = new Date(2026, 0, 14, 22, 30).getTime();
	const monday = new Date(2026, 0, 19, 9).getTime();

	it("is at 9 in the morning", () => {
		expect(tomorrow(wednesday)).toBe(new Date(2026, 0, 15, 9).getTime());
		expect(nextMonday(wednesday)).toBe(monday);
		expect(nextMonday(new Date(2026, 0, 18, 12).getTime())).toBe(monday);
		expect(nextMonday(new Date(2026, 0, 12, 8).getTime())).toBe(monday);
	});

	it("is said in words", () => {
		expect(untilText(snoozed({ until: null }), wednesday)).toBe("until it changes");
		expect(untilText(snoozed({ until: monday }), wednesday)).toBe("until Mon 09:00");
		expect(untilText(snoozed({ until: monday }), monday - 60_000)).toBe("until 09:00");
	});
});
