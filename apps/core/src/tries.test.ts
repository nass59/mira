import { appendFileSync, chmodSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { PID, PORT, readUntil, request, startCore } from "./test-core.ts";

const at = (minute: number) => `2026-01-15T10:${String(minute).padStart(2, "0")}:00.000Z`;

const BRANCH = "factory/7-try-a";

// Events with every field the factory writes, not only the ones Mira reads.
const started = {
	ts: at(0),
	type: "delivery.started",
	project: "acme/shop",
	ticket: "7",
	blueprint: "shop",
	branch: BRANCH,
	pid: PID,
};
const runStarted = (minute: number, stage: string) => ({
	ts: at(minute),
	type: "run.started",
	stage,
	runId: `try-a-${stage}`,
	maxBudgetUsd: 6,
});
const action = (minute: number, tool: string, summary: string) => ({
	ts: at(minute),
	type: "run.activity",
	stage: "implement",
	runId: "try-a-implement",
	tool,
	summary,
});
const runFinished = (minute: number, stage: string, next: string, costUsd: number) => ({
	ts: at(minute),
	type: "run.finished",
	stage,
	runId: `try-a-${stage}`,
	outcome: "ok",
	summary: "Done.",
	costUsd,
	next,
});
const opened = { ts: at(20), type: "pr.opened", number: 12, url: "https://example.com" };
const draft = { ...opened, draft: true };
const ready = (minute: number) => ({ ts: at(minute), type: "pr.ready", number: 12 });
const ci = (minute: number, what: "rerun" | "failed") => ({
	ts: at(minute),
	type: `ci.${what}`,
	number: 12,
	commit: "35d88a0844883e9d0993f356b3842551063d3c23",
});
const finished = (minute: number, outcome: string) => ({
	ts: at(minute),
	type: "delivery.finished",
	outcome,
	stages: [],
});
const decided = (minute: number, decision: string) => ({
	ts: at(minute),
	type: "gate.decided",
	decision,
	pullRequest: { number: 12, branch: BRANCH },
});

describe("the Blueprint of a try", () => {
	const stages = [
		{ name: "plan", to: [{ stage: "qa", when: "it is ready" }, { stage: "end" }] },
		{ name: "qa", to: [{ stage: "end" }] },
	];

	it("is the one its log has", async () => {
		const core = startCore();

		core.write("a", { ...started, start: "plan", stages }, runStarted(1, "plan"));

		const { tries, problems } = await core.snapshot();

		expect(problems).toEqual([]);
		expect(tries[0]?.blueprint).toEqual({
			isGuess: false,
			start: "plan",
			stages: [
				{ name: "plan", to: ["qa", "end"] },
				{ name: "qa", to: ["end"] },
			],
		});
	});

	it("is guessed for an older log, from those of its project that don't say it either", async () => {
		const core = startCore();
		const step = (minute: number, stage: string, next: string) => [
			runStarted(minute, stage),
			runFinished(minute + 1, stage, next, 1),
		];

		core.write(
			"a",
			started,
			...step(1, "implement", "qa"),
			...step(3, "qa", "implement"),
			...step(5, "implement", "qa"),
			...step(7, "qa", "review"),
			...step(9, "review", "pr"),
			...step(11, "pr", "end"),
		);
		core.write("b", { ...started, branch: "b" }, ...step(1, "triage", "docs"));
		core.write("c", { ...started, branch: "c", project: "acme/notes" }, ...step(1, "ping", "end"));
		core.write("d", { ...started, branch: "d", start: "plan", stages }, runStarted(1, "plan"));

		const { tries } = await core.snapshot();

		expect(tries[1]?.blueprint).toEqual({
			isGuess: true,
			start: "triage",
			stages: [
				{ name: "triage", to: ["implement", "end", "docs"] },
				{ name: "docs", to: [] },
				{ name: "implement", to: ["review", "qa"] },
				{ name: "qa", to: ["implement", "review"] },
				{ name: "review", to: ["implement", "pr"] },
				{ name: "pr", to: ["end"] },
			],
		});
		expect(tries[0]?.blueprint).toEqual(tries[1]?.blueprint);
		expect(tries[2]?.blueprint.stages).toEqual([{ name: "ping", to: ["end"] }]);
		expect(tries[3]?.blueprint.isGuess).toBe(false);
	});
});

describe("tries", () => {
	it("knows the pull request of a try whose log only says how it was decided", async () => {
		const core = startCore();

		core.write("try-a", started, finished(5, "handed_back"), decided(9, "approved"));

		const { tries } = await core.snapshot();

		expect(tries).toMatchObject([{ state: "merged", pullRequest: 12 }]);
	});

	it("tells a split issue from one with a question", async () => {
		const core = startCore();
		const created = { ts: at(4), type: "slices.created", waits: [], problem: undefined };

		core.write("a", started, { ...created, tickets: ["8", "9"] }, finished(5, "needs_info"));
		core.write("b", { ...started, ticket: "6", branch: "b" }, finished(5, "needs_info"));
		// None could be created, so the factory asks.
		core.write(
			"c",
			{ ...started, ticket: "5", branch: "c" },
			{ ...created, tickets: [], problem: "none could be, because a call failed" },
			finished(5, "needs_info"),
		);

		const { tries, problems } = await core.snapshot();

		expect(problems).toEqual([]);
		expect(tries.map(({ state }) => state)).toEqual(["split", "needs_info", "needs_info"]);
		expect(tries[0]?.splitInto.map(({ issue }) => issue)).toEqual(["8", "9"]);
	});

	it("shows a running try with its steps, costs, skills and latest action", async () => {
		const core = startCore();

		core.write(
			"try-a",
			started,
			runStarted(1, "triage"),
			runFinished(2, "triage", "implement", 0.25),
			runStarted(3, "implement"),
			action(4, "Skill", "tdd"),
			action(5, "Write", "src/cart.ts"),
		);

		const { tries, problems } = await core.snapshot();

		expect(problems).toEqual([]);
		expect(tries).toEqual([
			{
				id: "try-a",
				project: "acme/shop",
				issue: "7",
				state: "working",
				startedAt: at(0),
				endedAt: null,
				pausedUntil: null,
				readyAt: null,
				ciFailedAt: null,
				decidedAt: null,
				title: null,
				needsYou: false,
				pullRequest: null,
				lines: null,
				splitInto: [],
				dailyLimits: null,
				blueprint: {
					isGuess: true,
					start: "triage",
					stages: [
						{ name: "triage", to: ["implement", "end"] },
						{ name: "implement", to: [] },
					],
				},
				steps: [
					{
						stage: "triage",
						startedAt: at(1),
						endedAt: at(2),
						costUsd: 0.25,
						next: "implement",
						lastAction: null,
						model: null,
						skills: [],
						givenSkills: [],
					},
					{
						stage: "implement",
						startedAt: at(3),
						endedAt: null,
						costUsd: null,
						next: null,
						lastAction: { at: at(5), tool: "Write", summary: "src/cart.ts" },
						model: null,
						skills: ["tdd"],
						givenSkills: [],
					},
				],
			},
		]);
	});

	it.each([
		{ events: [opened, finished(21, "done")], state: "review" },
		{ events: [opened, finished(21, "done"), decided(30, "approved")], state: "merged" },
		{ events: [opened, finished(21, "done"), decided(30, "abandoned")], state: "closed" },
		{ events: [draft, finished(21, "done")], state: "ci" },
		{ events: [draft, finished(21, "done"), ready(25)], state: "review" },
		{ events: [draft, finished(21, "done"), ready(25), decided(30, "approved")], state: "merged" },
		{ events: [draft, finished(21, "done"), decided(30, "abandoned")], state: "closed" },
		{ events: [draft, finished(21, "handed_back")], state: "handed_back" },
		{ events: [draft, finished(21, "done"), ci(22, "rerun")], state: "ci" },
		{
			events: [draft, finished(21, "done"), ci(22, "rerun"), ci(23, "failed")],
			state: "ci_failed",
		},
		// A later commit failed too, and its jobs are rerun.
		{ events: [draft, finished(21, "done"), ci(23, "failed"), ci(24, "rerun")], state: "ci" },
		{ events: [draft, finished(21, "done"), ci(23, "failed"), ready(25)], state: "review" },
		{
			events: [draft, finished(21, "done"), ci(23, "failed"), decided(30, "abandoned")],
			state: "closed",
		},
		{ events: [finished(21, "done")], state: "done" },
		{ events: [finished(21, "needs_info")], state: "needs_info" },
		{ events: [finished(21, "handed_back")], state: "handed_back" },
		{ events: [finished(21, "failed")], state: "failed" },
		{ events: [finished(21, "stopped")], state: "stopped" },
	])("shows a try that ended as $state", async ({ events, state }) => {
		const core = startCore();

		core.write("try-a", started, runStarted(1, "implement"), ...events);

		expect((await core.snapshot()).tries).toMatchObject([{ state, endedAt: at(21) }]);
	});

	it("says when a draft became ready, also for the change round on it", async () => {
		const core = startCore();
		const round = { ...started, ts: at(22) };

		core.write("try-a", started, draft, finished(21, "done"));
		core.write("try-b", round, finished(24, "done"));

		expect((await core.snapshot()).tries).toMatchObject([
			{ state: "ci", readyAt: null },
			{ state: "ci", readyAt: null },
		]);

		core.write("try-a", ready(25));

		expect((await core.snapshot()).tries).toMatchObject([
			{ state: "review", readyAt: at(25) },
			{ state: "review", readyAt: at(25) },
		]);
	});

	it("waits for CI again after a change round on a draft whose CI failed", async () => {
		const core = startCore();
		const states = async () => (await core.snapshot()).tries.map(({ state }) => state);

		core.write("try-a", started, draft, finished(21, "done"), ci(23, "failed"));
		core.write("try-b", { ...started, ts: at(24) }, finished(26, "done"));

		expect(await states()).toEqual(["ci_failed", "ci"]);

		core.write("try-a", ci(28, "failed"));

		expect(await states()).toEqual(["ci_failed", "ci_failed"]);
		// Your wait on the round's try counts from there.
		expect((await core.snapshot()).tries.at(-1)).toMatchObject({ ciFailedAt: at(28) });
	});

	it("shows each step's model and given skills, and the try's daily limits", async () => {
		const core = startCore();
		const caps = { runUsd: 6, deliveryUsd: 15, dayUsd: 30, deliveriesPerDay: 10 };

		core.write(
			"try-a",
			{ ...started, caps },
			{ ...runStarted(1, "implement"), model: "claude-opus-5-5", skills: ["tdd"] },
		);
		core.write("try-b", { ...started, branch: "factory/8" }, runStarted(1, "implement"));

		const { tries } = await core.snapshot();

		expect(tries).toMatchObject([
			{
				dailyLimits: { usd: 30, tries: 10 },
				steps: [{ model: "claude-opus-5-5", givenSkills: ["tdd"], skills: [] }],
			},
			{ dailyLimits: null, steps: [{ model: null, givenSkills: [] }] },
		]);
	});

	it("shows a pause and its end, until the next step starts", async () => {
		const core = startCore();
		const paused = { ts: at(5), type: "delivery.paused", stage: "review", until: at(50) };

		core.write("try-a", started, runStarted(1, "review"), paused);

		const whilePaused = await core.snapshot();

		core.write("try-a", runStarted(50, "review"));

		const after = await core.snapshot();

		expect(whilePaused.tries).toMatchObject([{ state: "paused", pausedUntil: at(50) }]);
		expect(after.tries).toMatchObject([{ state: "working", pausedUntil: null }]);
	});

	it("shows a try as interrupted once its factory process is gone", async () => {
		const core = startCore();

		core.write("try-a", started, runStarted(1, "implement"));
		core.alive.clear();

		expect((await core.snapshot()).tries).toMatchObject([{ state: "interrupted" }]);
	});

	it("shows a refused try as handed back", async () => {
		const core = startCore();

		core.write("try-a", { ...started, type: "delivery.refused", why: "the daily limit" });

		expect((await core.snapshot()).tries).toMatchObject([
			{ state: "handed_back", endedAt: at(0), steps: [] },
		]);
	});

	it("gives a change round the pull request and decision of the try that opened it", async () => {
		const core = startCore();

		core.write("try-a", started, opened, finished(21, "done"), decided(50, "approved"));
		core.write("try-b", { ...started, ts: at(30), round: 1 }, finished(40, "done"));

		expect((await core.snapshot()).tries).toMatchObject([
			{ id: "try-a", state: "merged", pullRequest: 12 },
			{ id: "try-b", state: "merged", pullRequest: 12 },
		]);
	});
});

describe("logs Mira can't fully read", () => {
	it("skips an event type it does not know", async () => {
		const core = startCore();

		core.write("try-a", started, { ts: at(1), type: "coffee.brewed" });

		expect(await core.snapshot()).toMatchObject({ problems: [], tries: [{ state: "working" }] });
	});

	it("reports broken lines and still shows every try", async () => {
		const core = startCore();

		core.write("try-a", started, "{ not json", { ts: at(1), type: "run.started" });
		core.write("try-b", { ...started, ticket: "8", branch: "factory/8-try-b" });

		const { tries, problems } = await core.snapshot();

		expect(tries.map((aTry) => aTry.issue)).toEqual(["7", "8"]);
		expect(problems).toEqual(["The log of try try-a has 2 lines Mira can't read"]);
	});

	it("reports a log it may not open and still shows the others", async () => {
		const core = startCore();

		core.write("try-a", started);
		core.write("try-b", { ...started, ticket: "8", branch: "factory/8-try-b" });
		chmodSync(join(core.home, "deliveries", "try-a", "events.jsonl"), 0o000);

		const { tries, problems } = await core.snapshot();

		expect(tries.map((aTry) => aTry.issue)).toEqual(["8"]);
		expect(problems).toEqual(["The log of try try-a can't be opened"]);
	});

	it("waits for the end of a line the factory is still writing", async () => {
		const core = startCore();
		const line = JSON.stringify(runStarted(1, "triage"));

		core.write("try-a", started);

		const file = join(core.home, "deliveries", "try-a", "events.jsonl");

		appendFileSync(file, line.slice(0, 20));

		const half = await core.snapshot();

		appendFileSync(file, `${line.slice(20)}\n`);

		const whole = await core.snapshot();

		expect(half).toMatchObject({ problems: [], tries: [{ steps: [] }] });
		expect(whole).toMatchObject({ problems: [], tries: [{ steps: [{ stage: "triage" }] }] });
	});

	it("shows nothing before the factory's first try", async () => {
		expect(await startCore().snapshot()).toEqual({
			tries: [],
			queue: [],
			backlogs: [],
			outside: [],
			projects: [],
			unread: [],
			// It asks which projects you own.
			github: {
				answeredAt: null,
				silentSince: expect.any(String),
				unanswered: [],
				problem: null,
			},
			factoryOn: false,
			problems: [],
		});
	});
});

describe("the factory", () => {
	it("is on while a marked process lives, and off when a crash left only its marker", async () => {
		const core = startCore();

		core.mark(999);

		expect((await core.snapshot()).factoryOn).toBe(false);

		core.mark(PID);

		expect((await core.snapshot()).factoryOn).toBe(true);

		core.alive.clear();

		expect((await core.snapshot()).factoryOn).toBe(false);
	});
});

describe("event stream", () => {
	it("says the logs changed after a new event, and after the factory process ends", async () => {
		const core = startCore();

		core.write("try-a", started);

		const response = await core.handler(request("/events"), PORT);
		const reader = response.body?.getReader();
		const count = (received: string) => received.split("event: changed").length - 1;

		core.write("try-a", runStarted(1, "triage"));

		const received = await readUntil(reader, (text) => {
			if (count(text) === 1) {
				core.alive.clear();
			}

			return count(text) === 2;
		});

		expect(received).toContain("event: ready");
		expect((await core.snapshot()).tries).toMatchObject([{ state: "interrupted" }]);
	});

	it("writes nothing in the factory's folder", async () => {
		const core = startCore();

		core.write("try-a", started);
		core.mark(999);
		await core.snapshot();

		expect(readdirSync(core.home, { recursive: true }).sort()).toEqual([
			"deliveries",
			"deliveries/try-a",
			"deliveries/try-a/events.jsonl",
			"pids",
			"pids/999",
		]);
	});
});
