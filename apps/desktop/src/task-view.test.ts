import type { Step } from "@mira/contract/api";
import { describe, expect, it } from "vite-plus/test";
import {
	costOn,
	costText,
	liveOf,
	mainActionOf,
	outcomeOf,
	tellingStep,
	timeOf,
	toComeOf,
} from "./task-view.ts";
import { at, passed, step, aTry, withQa } from "./test-tries.ts";

const now = (minute: number) => Date.parse(at(minute));

const sentBack = aTry({
	steps: [
		passed("triage", 0, 1, 0.25, "implement"),
		passed("implement", 1, 11, 3, "review"),
		passed("review", 11, 12, 1, "implement"),
		step("implement", 12),
	],
});

describe("the steps still to come", () => {
	const after = (...steps: Step[]) => toComeOf(aTry({ steps }));

	it("are those after the running one, a review that runs again included", () => {
		expect(toComeOf(sentBack)).toEqual(["review", "pr"]);
	});

	it("have the architect only once triage chose it", () => {
		expect(after(step("triage", 0))).toEqual(["implement", "review", "pr"]);
		expect(after(passed("triage", 0, 1, 0.25, "architect"))).toEqual([
			"architect",
			"implement",
			"review",
			"pr",
		]);
	});

	it("start with a failed step that will run again", () => {
		const failed = step("review", 0, { endedAt: at(1) });

		expect(toComeOf(aTry({ state: "paused", steps: [failed] }))).toEqual(["review", "pr"]);
	});

	it("are those of a project's own Blueprint, and where it splits only those all its branches share", () => {
		const own = (...steps: Step[]) => toComeOf(aTry({ blueprint: withQa, steps }));

		expect(own(step("implement", 0))).toEqual(["qa", "review", "pr"]);
		expect(own(step("plan", 0))).toEqual(["review", "pr"]);
		expect(own(passed("review", 0, 1, 1, "qa"))).toEqual(["qa", "review", "pr"]);
	});

	it("are none for a try that is over, or that has reached its end", () => {
		expect(toComeOf({ ...sentBack, state: "interrupted" })).toEqual([]);
		expect(after(passed("pr", 0, 1, 0.1, "end"))).toEqual([]);
	});
});

describe("how long a step took", () => {
	const cut = step("implement", 4, { lastAction: { at: at(9), tool: "Bash", summary: "ls" } });

	it("counts until now while it runs", () => {
		expect(timeOf(cut, aTry({ steps: [cut] }), now(60))).toBe(56 * 60_000);
	});

	it.each(["interrupted", "merged"] as const)(
		"stops at the last sign of life of a try that is %s without an end in its log",
		(state) => {
			expect(timeOf(cut, aTry({ state, steps: [cut] }), now(600))).toBe(5 * 60_000);
		},
	);
});

describe("the step that explains how a try stands", () => {
	const implement = passed("implement", 0, 5, 2, "review");
	const review = passed("review", 5, 6, 1, "pr");

	it("is the last one", () => {
		expect(tellingStep(aTry({ steps: [implement, review] }))).toBe(1);
	});

	it("is the one before the pull request was opened", () => {
		expect(tellingStep(aTry({ steps: [implement, review, passed("pr", 6, 7, 0.1, "end")] }))).toBe(
			1,
		);
	});

	it("is the pull request's when that failed", () => {
		expect(tellingStep(aTry({ steps: [review, step("pr", 6, { endedAt: at(7) })] }))).toBe(1);
	});
});

it.each([
	{ stage: "qa", next: "implement", tone: "back", text: "Sent back to implement" },
	{ stage: "review", next: "qa", tone: "back", text: "Sent back to qa" },
	{ stage: "qa", next: "review", tone: "ok", text: "Passed to review" },
])("says $text for work that goes from $stage to $next", ({ stage, next, tone, text }) => {
	const shown = passed(stage, 0, 1, 1, next);

	expect(outcomeOf(shown, aTry({ blueprint: withQa, steps: [shown] }))).toMatchObject({
		text,
		tone,
	});
});

it.each(["triage", "architect", "qa"])(
	"says that %s needs an answer when it ends the try",
	(stage) => {
		const asks = passed(stage, 0, 1, 0.25, "end");

		expect(outcomeOf(asks, aTry({ state: "needs_info", steps: [asks] }))).toMatchObject({
			text: "Needs an answer from you",
			tone: "warn",
		});
	},
);

describe("what the agent is doing", () => {
	const working = (tool: string, summary: string) =>
		aTry({ steps: [step("implement", 0, { lastAction: { at: at(2), tool, summary } })] });

	it("says the latest action in words, with its age", () => {
		expect(liveOf(working("Write", "src/cart.ts"), now(3))).toEqual({
			tone: "work",
			label: "Writing",
			detail: "src/cart.ts",
			age: "1m ago",
		});
		expect(liveOf(working("browser_take_screenshot", ""), now(3))).toMatchObject({
			label: "In the browser",
			detail: "take screenshot",
		});
	});

	it("warns after 5 minutes of silence", () => {
		expect(liveOf(working("Bash", "bun run test"), now(7))).toMatchObject({
			tone: "warn",
			label: "Silent for 5m, last:",
			detail: "bun run test",
		});
	});

	it("warns about an interrupted try whatever its age", () => {
		const interrupted = { ...working("Bash", "ls"), state: "interrupted" as const };

		expect(liveOf(interrupted, now(2))).toMatchObject({ tone: "warn", label: "Interrupted" });
	});
});

describe("costs", () => {
	it("says what is not known yet, and what never will be", () => {
		expect(costText([sentBack])).toBe("$4.25 + this step");
		expect(costText([{ ...sentBack, state: "stopped" }])).toBe("at least $4.25");
		expect(costText([aTry({ state: "stopped", steps: [step("triage", 0)] })])).toBe("cost unknown");
	});

	it("counts the steps that ended on a day, not the tries that started on it", () => {
		const overnight = aTry({
			steps: [
				passed("implement", 0, 5, 2, "review"),
				passed("review", 24 * 60, 24 * 60 + 1, 1, "pr"),
			],
		});

		expect(costOn([overnight], now(0))).toBe(2);
		expect(costOn([overnight], now(24 * 60))).toBe(1);
	});
});

describe("the main button", () => {
	it.each([
		{ state: "review", needsYou: true, label: "Review PR #391", path: "pull/391" },
		{ state: "ci_failed", needsYou: true, label: "Open PR #391", path: "pull/391" },
		{ state: "merged", needsYou: false, label: "Open PR #391", path: "pull/391" },
		{ state: "needs_info", needsYou: true, label: "Answer on issue #7", path: "issues/7" },
		// A change round: the issue says why, not the pull request.
		{ state: "handed_back", needsYou: true, label: "Open issue #7", path: "issues/7" },
	] as const)("of a task in $state is $label", ({ state, needsYou, label, path }) => {
		const latest = aTry({ state, needsYou, pullRequest: 391 });

		expect(mainActionOf({ issue: "7", latest })).toEqual({ label, path, isYours: needsYou });
	});

	it("opens the issue of a task without a pull request", () => {
		expect(mainActionOf({ issue: "7" }).path).toBe("issues/7");
		expect(mainActionOf({ issue: "7", latest: aTry({ state: "done" }) }).path).toBe("issues/7");
	});
});
