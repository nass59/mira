import { describe, expect, it } from "vite-plus/test";
import {
	costOn,
	costText,
	liveOf,
	mainActionOf,
	outcomeOf,
	stationsOf,
	timesSentBack,
} from "./task-view.ts";
import { at, passed, step, aTry } from "./test-tries.ts";

const now = (minute: number) => Date.parse(at(minute));

const sentBack = aTry({
	steps: [
		passed("triage", 0, 1, 0.25, "implement"),
		passed("implement", 1, 11, 3, "review"),
		passed("review", 11, 12, 1, "implement"),
		step("implement", 12),
	],
});

describe("the line of steps", () => {
	it("goes back to implement after a review, and adds up the time and cost of both runs", () => {
		const stations = stationsOf(sentBack, now(14));

		expect(stations.map(({ name, state, note }) => [name, state, note])).toEqual([
			["Triage", "done", "1m · $0.25"],
			["Implement", "current", "12m · $3.00"],
			["Review", "again", "runs again"],
			["Pull request", "todo", "not started"],
		]);
		expect(timesSentBack(sentBack)).toBe(1);
	});

	it("puts the architect between triage and implement, only for a try that had one", () => {
		const steps = [passed("triage", 0, 1, 0.25, "architect"), step("architect", 1)];

		expect(stationsOf(aTry({ steps }), now(3)).map(({ name, state }) => [name, state])).toEqual([
			["Triage", "done"],
			["Architect", "current"],
			["Implement", "todo"],
			["Review", "todo"],
			["Pull request", "todo"],
		]);
		expect(stationsOf(sentBack, now(14)).map(({ name }) => name)).not.toContain("Architect");
	});

	it.each(["triage", "architect"])("says that %s needs an answer when it ends the try", (stage) => {
		const asks = passed(stage, 0, 1, 0.25, "end");
		const ended = aTry({ state: "needs_info", steps: [asks] });

		expect(outcomeOf(asks, ended).text).toBe("Needs an answer from you");
	});

	it.each(["failed", "handed_back", "stopped", "interrupted"] as const)(
		"marks where a try that ended as %s broke off",
		(state) => {
			const ended = aTry({ state, endedAt: at(9), steps: [step("implement", 4)] });

			expect(stationsOf(ended, now(60)).map((station) => [station.state, station.note])).toEqual([
				["skipped", "not needed"],
				["broken", "5m"],
				["todo", "not started"],
				["todo", "not started"],
			]);
		},
	);

	it("shows only a project's own stages when it uses none of the usual ones", () => {
		const stations = stationsOf(aTry({ steps: [step("ping", 0)] }), now(1));

		expect(stations.map((station) => station.name)).toEqual(["ping"]);
	});
});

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
		expect(costText([{ ...sentBack, state: "stopped" }])).toBe("$4.25 + unknown");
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
