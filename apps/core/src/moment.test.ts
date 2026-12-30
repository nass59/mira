import type { Try } from "@mira/contract/api";
import { logSchema } from "@mira/contract/factory-log";
import { recentLogs, triesAt } from "@mira/core/moment";
import { describe, expect, it } from "vite-plus/test";
import { PID, PORT, request, startCore } from "./test-core.ts";

const NOW = Date.parse("2026-01-15T12:00:00.000Z");
const at = (minute: number) => new Date(NOW + minute * 60_000).toISOString();

const started = (minute: number, ticket = "7", branch = `factory/${ticket}-a`) => ({
	ts: at(minute),
	type: "delivery.started" as const,
	project: "acme/shop",
	ticket,
	branch,
	pid: PID,
});
const runStarted = (minute: number, stage: string) => ({
	ts: at(minute),
	type: "run.started" as const,
	stage,
});
const action = (minute: number) => ({
	ts: at(minute),
	type: "run.activity" as const,
	tool: "Write",
	summary: "src/cart.ts",
});
const ended = (minute: number, outcome: "done" | "needs_info" | "stopped") => ({
	ts: at(minute),
	type: "delivery.finished" as const,
	outcome,
});
const opened = { ts: at(-20), type: "pr.opened" as const, number: 8 };
const merged = { ts: at(-10), type: "gate.decided" as const, decision: "approved" as const };

const live = (more: Partial<Try>): Try => ({
	id: "a",
	project: "acme/shop",
	issue: "7",
	title: "Remember the currency",
	state: "merged",
	startedAt: at(-60),
	endedAt: at(-20),
	pausedUntil: null,
	readyAt: null,
	ciFailedAt: null,
	decidedAt: at(-10),
	pullRequest: 8,
	lines: null,
	needsYou: false,
	dailyLimits: null,
	blueprint: { isGuess: true, start: "implement", stages: [{ name: "implement", to: ["qa"] }] },
	steps: [],
	splitInto: [],
	...more,
});

const stateAt = (tries: Try[]) => tries.map(({ id, state, needsYou }) => [id, state, needsYou]);

describe("the tries at a moment", () => {
	const logs = [
		{
			id: "a",
			events: [
				started(-60),
				runStarted(-59, "implement"),
				action(-50),
				opened,
				ended(-20, "done"),
				merged,
			],
		},
	];

	it.each([
		{ when: "before it started", minute: -61, expected: [] },
		{ when: "while it ran", minute: -40, expected: [["a", "working", false]] },
		{ when: "once it waited for a review", minute: -15, expected: [["a", "review", true]] },
		{ when: "after the merge", minute: -5, expected: [["a", "merged", false]] },
	])("follows a try $when", ({ minute, expected }) => {
		expect(stateAt(triesAt(logs, [live({})], NOW + minute * 60_000))).toEqual(expected);
	});

	it.each([
		{ minute: -15, expected: [["a", "ci", false]] },
		{ minute: -11, expected: [["a", "review", true]] },
	])("waits for you only once a draft is ready", ({ minute, expected }) => {
		const ready = { ts: at(-12), type: "pr.ready" as const };
		const events = [started(-60), { ...opened, draft: true }, ended(-20, "done"), ready, merged];

		expect(stateAt(triesAt([{ id: "a", events }], [live({})], NOW + minute * 60_000))).toEqual(
			expected,
		);
	});

	it("waits for you from when CI failed", () => {
		const failed = { ts: at(-12), type: "ci.failed" as const };
		const events = [started(-60), { ...opened, draft: true }, ended(-20, "done"), failed];
		const states = (minute: number) =>
			stateAt(triesAt([{ id: "a", events }], [live({})], NOW + minute * 60_000));

		expect(states(-15)).toEqual([["a", "ci", false]]);
		expect(states(-11)).toEqual([["a", "ci_failed", true]]);
	});

	it("keeps the title, which only GitHub knows", () => {
		expect(triesAt(logs, [live({})], NOW - 40 * 60_000)).toMatchObject([
			{ title: "Remember the currency", pullRequest: null },
		]);
	});

	it("keeps the Blueprint, which may be a guess from older logs", () => {
		expect(triesAt(logs, [live({})], NOW)[0]?.blueprint).toEqual(live({}).blueprint);
	});

	it("takes a try without a recent log as it is", () => {
		const old = live({ id: "old", issue: "3", state: "needs_info", needsYou: true });

		expect(triesAt([], [old], NOW)).toEqual([old]);
	});

	it("stops waiting for an issue once a new try starts", () => {
		const twoTries = [
			{ id: "a", events: [started(-60), ended(-50, "needs_info")] },
			{ id: "b", events: [started(-30, "7", "factory/7-b")] },
		];
		const tries = [live({}), live({ id: "b", startedAt: at(-30) })];

		expect(stateAt(triesAt(twoTries, tries, NOW - 40 * 60_000))).toEqual([
			["a", "needs_info", true],
		]);
		expect(stateAt(triesAt(twoTries, tries, NOW))).toEqual([
			["a", "needs_info", false],
			["b", "working", false],
		]);
	});

	it("does not show a try as working after the factory that ran it stopped", () => {
		const cut = [{ id: "a", events: [started(-60), runStarted(-59, "implement"), action(-50)] }];
		const lastAction = { at: at(-50), tool: "Write", summary: "src/cart.ts" };
		const [step] = triesAt(cut, [live({})], NOW)[0]?.steps ?? [];
		const aTry = live({ state: "interrupted", steps: step ? [{ ...step, lastAction }] : [] });

		expect(stateAt(triesAt(cut, [aTry], NOW - 55 * 60_000))).toEqual([["a", "working", false]]);
		expect(stateAt(triesAt(cut, [aTry], NOW))).toEqual([["a", "interrupted", true]]);
	});
});

describe("the recent logs", () => {
	const DAY = 24 * 60;

	it("are those of the last 24 hours, with the opener of a pull request worked on since", () => {
		const logs = [
			{ id: "old", events: [started(-3 * DAY, "1"), ended(-2 * DAY, "done")] },
			{ id: "opener", events: [started(-3 * DAY, "7"), ended(-2 * DAY, "done")] },
			{ id: "round", events: [started(-60, "7")] },
			{ id: "empty", events: [] },
		];

		expect(recentLogs(logs, NOW).map((log) => log.id)).toEqual(["opener", "round"]);
	});

	it("are served whole, and only to who holds the token", async () => {
		const core = startCore();
		const event = { ...started(0), ts: new Date().toISOString() };

		core.write("try-a", event);

		const response = await core.handler(request("/recent"), PORT);
		const refused = await core.handler(request("/recent", { authorization: "Bearer no" }), PORT);

		expect(logSchema.array().parse(await response.json())).toMatchObject([
			{ id: "try-a", events: [{ type: "delivery.started", ticket: "7" }] },
		]);
		expect(refused.status).toBe(401);
	});
});
