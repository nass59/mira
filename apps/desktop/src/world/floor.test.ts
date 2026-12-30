import type { QueuedIssue, Snapshot, Try } from "@mira/contract/api";
import type { FactoryEvent, Log } from "@mira/contract/factory-log";
import { describe, expect, it } from "vite-plus/test";
import {
	at,
	aTry,
	githubAt,
	outsideWork,
	passed,
	projectsOf,
	step,
	withQa,
} from "../test-tries.ts";
import { type Floor, floorAt, titleOf } from "./floor.ts";
import { QUEUE, TRAY } from "./layout.ts";

const NOW = Date.parse(at(30));

type More = {
	hidden?: string[];
	asleep?: string[];
	now?: number;
	past?: Log[];
} & Partial<Snapshot>;

const floorOf = (tries: Try[], { hidden = [], asleep = [], now = NOW, past, ...more }: More = {}) =>
	floorAt({
		snapshot: {
			tries,
			queue: [],
			backlogs: [],
			outside: [],
			projects: projectsOf(tries),
			unread: [],
			github: githubAt(30),
			factoryOn: true,
			problems: [],
			...more,
		},
		hidden,
		asleep: new Set(asleep),
		now,
		past,
	});

const placesOf = ({ machines }: Floor) =>
	machines.flatMap(({ crates }) => crates.map(({ issue, place }) => [issue, place]));
const stationsOf = ({ machines }: Floor) =>
	machines[0]?.layout.stations.map(({ name }) => name) ?? [];
const titleAt = ({ machines, isOn }: Floor) => titleOf(machines, isOn);

const review = { state: "review", needsYou: true, endedAt: at(20), pullRequest: 3 } as const;
const queued = (issue: string, project = "acme/shop"): QueuedIssue => ({
	project,
	issue,
	title: "Sort",
});

describe("which machines there are", () => {
	it("has one per project the factory worked on, in the order it first did, unless hidden", () => {
		const tries = ["acme/b", "acme/c", "acme/a"].map((project) => aTry({ id: project, project }));
		const floor = floorOf(tries, { hidden: ["acme/c"] });

		expect(floor.machines.map(({ project }) => project)).toEqual(["acme/b", "acme/a"]);
	});

	it("has none for a project with only outside work", () => {
		const floor = floorOf([], { outside: [outsideWork()], projects: ["acme/shop"] });

		expect(floor.machines).toEqual([]);
		expect(titleAt(floor)).toBe("No task yet");
	});

	it("follows the newest Blueprint that a log says, not an older one or a guess", () => {
		const isGuess = { isGuess: true, start: "triage", stages: [{ name: "triage", to: [] }] };
		const old = aTry({ state: "merged" });

		expect(
			stationsOf(
				floorOf([
					old,
					aTry({ id: "b", issue: "8", blueprint: withQa }),
					aTry({ id: "c", issue: "9", state: "done", blueprint: isGuess }),
				]),
			),
		).toEqual(withQa.stages.map(({ name }) => name));
	});

	it("keeps a station for a stage that is gone, only while a task on screen used it", () => {
		const blueprint = {
			isGuess: false,
			start: "implement",
			stages: [
				{ name: "implement", to: ["pr"] },
				{ name: "pr", to: ["end"] },
			],
		};
		const steps = [
			passed("implement", 1, 2, 1, "audit"),
			passed("audit", 2, 3, 1, "pr"),
			step("pr", 3),
		];
		const newer = aTry({ id: "b", issue: "8", state: "merged", blueprint });

		expect(stationsOf(floorOf([aTry({ steps }), newer]))).toEqual(["implement", "audit", "pr"]);
		expect(stationsOf(floorOf([aTry({ steps, state: "merged" }), newer]))).toEqual([
			"implement",
			"pr",
		]);
	});
});

describe("where the crates stand", () => {
	it("puts work at its stage, also one Mira doesn't know, and what waits for you in the tray", () => {
		const tries = [
			aTry({ issue: "1", blueprint: withQa, steps: [step("qa", 1)] }),
			aTry({ id: "b", issue: "2", blueprint: withQa, steps: [step("pr", 1)], ...review }),
			aTry({ id: "c", issue: "3", blueprint: withQa, state: "ci", steps: [step("pr", 1)] }),
		];

		expect(placesOf(floorOf(tries, { queue: [queued("4"), queued("5", "acme/other")] }))).toEqual([
			["4", QUEUE],
			["1", "qa"],
			["3", "pr"],
			["2", TRAY],
		]);
	});

	it("leaves out what is snoozed, finished or outside the factory", () => {
		const tries = [
			aTry({ issue: "1", ...review }),
			aTry({ id: "b", issue: "2", state: "merged" }),
			aTry({ id: "c", issue: "3", state: "stopped" }),
		];
		const { machines } = floorOf(tries, {
			asleep: ["acme/shop#1"],
			outside: [outsideWork()],
		});

		expect(machines[0]?.crates).toEqual([]);
		expect([...(machines[0]?.merged ?? [])]).toEqual(["acme/shop#2"]);
	});

	it("puts a try that has not started a stage with what is up next, and stacks the longest wait first", () => {
		const tries = [
			aTry({ issue: "1", ...review, endedAt: at(25) }),
			aTry({ id: "b", issue: "2", ...review }),
			aTry({ id: "c", issue: "3" }),
		];
		const crates = floorOf(tries).machines[0]?.crates ?? [];

		expect(crates.map(({ issue, place, slot }) => [issue, place, slot])).toEqual([
			["3", QUEUE, 0],
			["2", TRAY, 0],
			["1", TRAY, 1],
		]);
	});
});

describe("the title", () => {
	const limits = { dailyLimits: { usd: 10, tries: 3 } };
	const running = aTry({ steps: [step("implement", 1)] });

	it("counts what is on the machines, without outside work", () => {
		const tries = [running, aTry({ id: "b", issue: "8", ...review })];

		expect(titleAt(floorOf(tries, { outside: [outsideWork()] }))).toBe(
			"1 running, 1 waiting for you",
		);
		expect(titleAt(floorOf([running]))).toBe("1 running");
		expect(titleAt(floorOf([aTry({ state: "merged" })]))).toBe("Nothing is running");
	});

	it("counts a paused task as running, as Home does", () => {
		const paused = aTry({ state: "paused", steps: [step("implement", 1)] });

		expect(titleAt(floorOf([paused]))).toBe("1 running");
	});

	it("says that the factory is off", () => {
		expect(titleAt(floorOf([running], { factoryOn: false }))).toBe("Factory off");
	});

	it("says that a day's limit is reached, counting the hidden projects too", () => {
		const spent = aTry({
			id: "b",
			project: "acme/hidden",
			state: "merged",
			steps: [passed("implement", 1, 5, 10, "end")],
			...limits,
		});
		const tries = [aTry({ ...running, ...limits }), spent];

		expect(titleAt(floorOf(tries, { hidden: ["acme/hidden"] }))).toBe("Today's limit is reached");
		expect(titleAt(floorOf(tries.slice(0, 1)))).toBe("1 running");
	});

	it("counts on while another project may still start work", () => {
		const other = aTry({
			id: "b",
			project: "acme/web",
			state: "merged",
			steps: [passed("implement", 1, 5, 10, "end")],
			dailyLimits: { usd: 50, tries: 9 },
		});
		const floor = floorOf([aTry({ ...running, ...limits }), other]);

		expect(floor.machines.map(({ isAtLimit }) => isAtLimit)).toEqual([true, false]);
		expect(titleAt(floor)).toBe("1 running");
	});
});

describe("the replay", () => {
	const run = (minute: number, stage: string): FactoryEvent => ({
		ts: at(minute),
		type: "run.started",
		stage,
	});
	const passOn = (minute: number, next: string): FactoryEvent => ({
		ts: at(minute),
		type: "run.finished",
		next,
		summary: null,
	});
	// It went through a stage that the project's newest Blueprint no longer has.
	const past: Log[] = [
		{
			id: "try-a",
			events: [
				{
					ts: at(0),
					type: "delivery.started",
					project: "acme/shop",
					ticket: "7",
					branch: "factory/7-a",
				},
				run(1, "implement"),
				passOn(5, "audit"),
				run(5, "audit"),
				passOn(9, "pr"),
				run(9, "pr"),
				passOn(10, "end"),
				{ ts: at(10), type: "pr.opened", number: 3 },
				{ ts: at(10), type: "delivery.finished", outcome: "done" },
				{ ts: at(20), type: "gate.decided", decision: "approved" },
			],
		},
	];
	const blueprint = {
		isGuess: false,
		start: "implement",
		stages: [
			{ name: "implement", to: ["pr"] },
			{ name: "pr", to: ["end"] },
		],
	};
	const live = [
		aTry({
			state: "merged",
			endedAt: at(10),
			decidedAt: at(20),
			pullRequest: 3,
			steps: [
				passed("implement", 1, 5, 1, "audit"),
				passed("audit", 5, 9, 1, "pr"),
				passed("pr", 9, 10, 1, "end"),
			],
		}),
		aTry({ id: "b", issue: "8", state: "merged", startedAt: at(25), blueprint }),
	];
	const then = (minute: number, more: More = {}) =>
		floorOf(live, { now: Date.parse(at(minute)), past, ...more });

	it("shows where each task was, and takes it away once merged", () => {
		expect(placesOf(then(2))).toEqual([["7", "implement"]]);
		expect(placesOf(then(6))).toEqual([["7", "audit"]]);
		expect(placesOf(then(15))).toEqual([["7", TRAY]]);
		expect(placesOf(then(22))).toEqual([]);
	});

	it("keeps every machine and its shape from the first moment to the last", () => {
		const [first, ...others] = [-5, 2, 6, 15, 22, 29].map((minute) =>
			then(minute).machines.map(({ project, layout }) => ({ project, layout })),
		);

		expect(stationsOf(then(-5))).toEqual(["implement", "audit", "pr"]);
		expect(others).toEqual(others.map(() => first));
	});

	it("leaves out what is only known now: what is up next, and that the factory is off", () => {
		const floor = then(6, { queue: [queued("9")], factoryOn: false });

		expect(placesOf(floor)).toEqual([["7", "audit"]]);
		expect(titleAt(floor)).toBe("1 running");
	});
});
