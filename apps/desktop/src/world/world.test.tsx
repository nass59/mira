import type { QueuedIssue, Snapshot, Task } from "@mira/contract/api";
import type { FactoryEvent, Log } from "@mira/contract/factory-log";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { at, githubAt, passed, step, task } from "../test-tasks.ts";
import { projectColours } from "./colours.ts";
import { rideOf } from "./crate.tsx";
import { viewOf } from "./camera.ts";
import { roomsFor, spotIn } from "./map.ts";
import { lanesOf } from "./memory.tsx";
import { nextMoment, type Span, spansOf } from "./replay.ts";
import { busiestRoom, sceneAt, wrap } from "./scene.ts";
import { skyAt } from "./sky.ts";
import { spineOf } from "./workers.tsx";
import { Island } from "./world.tsx";

const NOW = Date.parse(at(30));
const DAY = 24 * 60;

const scene = (
	tasks: Task[],
	{ queue = [], logs = [] }: { queue?: QueuedIssue[]; logs?: Log[] } = {},
) => sceneAt(roomsFor(tasks), tasks, queue, logs, NOW);

const write = (minute: number, tool = "Write"): FactoryEvent => ({
	ts: at(minute),
	type: "run.activity",
	tool,
	summary: "src/cart/total.ts",
});
const checked = (minute: number, ok: boolean): FactoryEvent => ({
	ts: at(minute),
	type: "checks.finished",
	checks: [{ check: "test", ok }],
});
const started = (minute: number, stage: string): FactoryEvent => ({
	ts: at(minute),
	type: "run.started",
	stage,
});

describe("where the crates stand", () => {
	it.each([
		{ place: "triage", more: {} },
		{ place: "architect", more: { steps: [step("architect", 1)] } },
		{ place: "implement", more: { steps: [step("implement", 1)] } },
		// A stage of another Blueprint has no room of its own.
		{ place: "implement", more: { steps: [step("translate", 1)] } },
		{ place: "review", more: { steps: [step("review", 1)] } },
		{
			place: "you",
			more: { steps: [step("review", 1)], state: "interrupted" as const, needsYou: true },
		},
		{ place: "pr", more: { steps: [step("pr", 1)], state: "ci" as const } },
		{ place: "you", more: { state: "review" as const, needsYou: true } },
		{ place: "you", more: { state: "ci_failed" as const, needsYou: true } },
		{ place: "truck", more: { state: "merged" as const, decidedAt: at(20) } },
	])("puts a task in $place", ({ place, more }) => {
		expect(scene([task(more)]).crates).toMatchObject([{ place, task: "task-a" }]);
	});

	it("leaves out what was merged more than a day ago, and what needs nobody", () => {
		const tasks = [
			task({ issue: "1", state: "merged", decidedAt: at(-DAY) }),
			task({ issue: "2", state: "stopped" }),
		];

		expect(scene(tasks).crates).toEqual([]);
	});

	it("shows a new try of an issue as the same crate", () => {
		const tasks = [
			task({ id: "first", state: "failed", needsYou: false }),
			task({ id: "second", steps: [step("implement", 1)] }),
		];

		expect(scene(tasks).crates).toMatchObject([{ key: "acme/shop#7", task: "second" }]);
	});

	it("keeps the tasks without a free bench on the belt, without a robot", () => {
		const tasks = ["1", "2", "3", "4"].map((issue) =>
			task({ id: issue, issue, steps: [step("implement", 1)] }),
		);
		const { crates, workers } = scene(tasks);

		expect(new Set(crates.map(({ spot }) => `${spot.x} ${spot.y}`)).size).toBe(4);
		expect(workers.filter((worker) => worker.mood !== "idle")).toHaveLength(3);
	});

	it("stacks the crates that no longer fit beside each other", () => {
		expect(spotIn("truck", 3)).toEqual({ ...spotIn("truck", 0), z: spotIn("truck", 0).z + 18 });
	});
});

describe("the architect's room", () => {
	const planned = [
		passed("triage", 0, 1, 0.2, "architect"),
		passed("architect", 1, 5, 1.5, "implement"),
	];
	const names = (tasks: Task[]) => roomsFor(tasks).map(({ name }) => name);
	const ends = (tasks: Task[]) => {
		const rooms = roomsFor(tasks);

		return rooms.map(({ x, w }, index) => [x + w, rooms[index + 1]?.x ?? x + w]);
	};

	it("is there only when a task shown went through it", () => {
		expect(names([task({ steps: [step("implement", 1)] })])).toEqual([
			"triage",
			"implement",
			"review",
			"pr",
		]);
		expect(names([task(), task({ id: "planned", state: "merged", steps: planned })])).toEqual([
			"triage",
			"architect",
			"implement",
			"review",
			"pr",
		]);
	});

	it("takes its place from Implement: the rooms still touch, and every bench is where it was", () => {
		const withArchitect = [task({ steps: planned })];
		const benches = (tasks: Task[]) => roomsFor(tasks).flatMap((room) => room.benches);

		expect(ends(withArchitect).every(([end, next]) => end === next)).toBe(true);
		expect(benches(withArchitect)).toEqual(benches([]));
	});

	it("has its own robot, crate and costs, and leaves Implement's alone", () => {
		const tasks = [
			task({ steps: [...planned.slice(0, 1), step("architect", 29)] }),
			task({ id: "b", issue: "8", steps: [...planned, step("implement", 29)] }),
		];
		const { crates, workers, costs } = scene(tasks);

		expect(crates.map(({ place, isOpen }) => [place, isOpen])).toEqual([
			["architect", true],
			["implement", true],
		]);
		expect(workers.filter(({ mood }) => mood === "work").map(({ room }) => room)).toEqual([
			"architect",
			"implement",
		]);
		expect(costs).toMatchObject({ triage: 0.4, architect: 1.5, implement: 0 });
		expect(busiestRoom(roomsFor(tasks), tasks.slice(0, 1))).toBe("architect");
	});

	it("gives the camera the whole island back once the room is gone", () => {
		const whole = viewOf(roomsFor([]), null, 0.5);

		expect(viewOf(roomsFor([]), "architect", 0.5)).toEqual(whole);
		expect(viewOf(roomsFor([task({ steps: planned })]), "architect", 0.5)).not.toEqual(whole);
	});
});

describe("what a crate shows", () => {
	const events = [started(1, "implement"), write(2), write(3, "Edit"), write(4, "Read")];

	it("gets a piece for each file written or edited", () => {
		const { crates } = scene([task({ steps: [step("implement", 1)] })], {
			logs: [{ id: "task-a", events }],
		});

		expect(crates).toMatchObject([{ isOpen: true, pieces: 2, seal: null }]);
	});

	it("carries the result of its latest checks once it leaves implement", () => {
		const logs = [
			{
				id: "task-a",
				events: [...events, checked(5, false), started(6, "implement"), checked(7, true)],
			},
		];

		expect(scene([task({ steps: [step("review", 8)] })], { logs }).crates).toMatchObject([
			{ isOpen: false, seal: "ok" },
		]);
	});
});

describe("what the robots do", () => {
	const lastAction = (minute: number, tool = "Write") => ({ at: at(minute), tool, summary: "" });

	it.each([
		{ says: "Writing", mood: "work", more: { lastAction: lastAction(29) } },
		{ says: "Browsing", mood: "work", more: { lastAction: lastAction(29, "browser_navigate") } },
		{ says: "Silent 10m", mood: "quiet", more: { lastAction: lastAction(20) } },
	])("says $says", ({ says, mood, more }) => {
		const { workers } = scene([task({ steps: [step("implement", 1, more)] })]);

		expect(workers.find((worker) => worker.says !== "")).toMatchObject({ says, mood });
	});

	it("says why a task can't go on", () => {
		const { workers } = scene([task({ state: "paused" })]);

		expect(workers[0]).toMatchObject({ says: "Paused", mood: "stuck" });
	});

	it("keeps the pull request room's bench for a task at work, not one that waits for CI", () => {
		const waits = task({ id: "a", issue: "1", state: "ci", steps: [step("pr", 1)] });
		const works = task({ id: "b", issue: "2", steps: [step("pr", 29)] });
		const says = (tasks: Task[]) => scene(tasks).workers.at(-1)?.says;

		expect(says([waits])).toBe("CI running");
		expect(says([waits, works])).toBe("Starting");
	});

	it("knows the room with the latest action, for the camera to follow", () => {
		const tasks = [
			task({ steps: [step("review", 1, { lastAction: lastAction(20) })] }),
			task({ id: "b", issue: "8", steps: [step("implement", 1, { lastAction: lastAction(25) })] }),
		];

		expect(busiestRoom(roomsFor(tasks), tasks)).toBe("implement");
		expect(busiestRoom(roomsFor([]), [task({ state: "done" })])).toBeNull();
	});
});

describe("the boards and the coins", () => {
	it("shows the last report without its Markdown, and the actions without their folders", () => {
		const logs: Log[] = [
			{
				id: "task-a",
				events: [
					started(1, "triage"),
					{
						ts: at(2),
						type: "run.finished",
						next: "implement",
						summary: "**Ready.** `total` exists",
					},
					started(2, "implement"),
					write(3),
				],
			},
		];
		const steps = [passed("triage", 1, 2, 0.2, "implement"), step("implement", 2)];

		expect(scene([task({ steps })], { logs }).boards).toMatchObject({
			triage: ["#7 Ready. total", "exists"],
			implement: ["#7 Writing total.ts"],
		});
	});

	it("tells apart the books of skills that start alike", () => {
		const names = ["tdd", "house-writing", "house-drawing"];

		expect(names.map(spineOf)).toEqual(["tdd", "writing", "drawing"]);
	});

	it("breaks words over lines, and stops at the last one", () => {
		expect(wrap("one two three four", 7, 2)).toEqual(["one two", "three"]);
	});

	it("counts what each room spent in the last 24 hours", () => {
		const steps = [
			passed("implement", -2 * DAY, -2 * DAY + 5, 9, "review"),
			passed("implement", 1, 9, 2, "review"),
			passed("review", 9, 12, 0.5, "implement"),
		];

		expect(scene([task({ steps })]).costs).toEqual({
			triage: 0,
			architect: 0,
			implement: 2,
			review: 0.5,
			pr: 0,
		});
	});
});

describe("the replay", () => {
	const span = (from: number, to: number, more: Partial<Span> = {}): Span => ({
		id: `${from}`,
		project: "acme/shop",
		start: Date.parse(at(from)),
		end: Date.parse(at(to)),
		mergedAt: null,
		...more,
	});

	it("takes when each task ran: until now, its end, or its last sign of life", () => {
		const steps = [step("implement", 1, { lastAction: { at: at(9), tool: "Write", summary: "" } })];
		const tasks = [
			task({ id: "running" }),
			task({ id: "ended", state: "done", endedAt: at(12) }),
			task({ id: "interrupted", state: "interrupted", steps }),
			task({ id: "old", startedAt: at(-3 * DAY), endedAt: at(-2 * DAY), state: "done" }),
		];

		expect(spansOf(tasks, NOW).map(({ id, end }) => [id, new Date(end).toISOString()])).toEqual([
			["running", at(30)],
			["ended", at(12)],
			["interrupted", at(9)],
		]);
	});

	it("skips the time without work, up to just before the next task", () => {
		const spans = [span(0, 5), span(25, 28)];

		expect(nextMoment(spans, Date.parse(at(6)), NOW)).toBe(Date.parse(at(25)) - 20_000);
	});

	it("reaches now in about 40 seconds, whatever ran", () => {
		const spans = [span(0, 12, { mergedAt: Date.parse(at(20)) }), span(3, 28)];
		let moment = Date.parse(at(0));
		let ticks = 0;

		while (moment < NOW && ticks < 1_000) {
			moment = nextMoment(spans, moment, NOW);
			ticks += 1;
		}

		expect(ticks).toBeGreaterThan(200);
		expect(ticks).toBeLessThan(500);
	});

	it("puts tasks that ran together above each other", () => {
		expect(lanesOf([span(0, 9), span(5, 12), span(10, 15)]).map(({ lane }) => lane)).toEqual([
			0, 1, 0,
		]);
	});
});

describe("the ride of a crate", () => {
	it("starts and ends at its places, with every part in order", () => {
		const { keyframes, time } = rideOf({ x: 0, y: 30, z: 15 }, { x: 200, y: 30, z: 15 }, false);
		const offsets = keyframes.map(({ offset }) => offset);

		expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
		expect([offsets[0], offsets.at(-1)]).toEqual([0, 1]);
		expect(time).toBeLessThanOrEqual(2_200);
	});
});

describe("the light", () => {
	it.each([
		{ hour: 3, name: "night" },
		{ hour: 8, name: "dawn" },
		{ hour: 13, name: "day" },
		{ hour: 17, name: "dusk" },
		{ hour: 23, name: "night" },
	])("is $name at $hour:00", ({ hour, name }) => {
		expect(skyAt(new Date(2026, 0, 15, hour).getTime()).name).toBe(name);
	});
});

describe("the colours of projects", () => {
	it("stay as projects arrive, and turn grey beyond four", () => {
		const tasks = ["d", "a", "c", "b", "e"].map((project) => task({ project }));

		expect([...projectColours(tasks)]).toEqual([
			["d", "project-1"],
			["a", "project-2"],
			["c", "project-3"],
			["b", "project-4"],
			["e", "project-other"],
		]);
	});
});

describe("the World", () => {
	function island(more: Partial<Snapshot>, logs: Log[] = []) {
		const snapshot = {
			tasks: [],
			queue: [],
			unread: [],
			github: githubAt(30),
			factoryOn: true,
			problems: [],
			...more,
		};

		return renderToStaticMarkup(
			<Island
				snapshot={snapshot}
				logs={logs}
				colours={projectColours(snapshot.tasks)}
				now={NOW}
				onOpen={() => {}}
			/>,
		);
	}

	it("names each crate and each place, for who can't see the drawing", () => {
		const html = island({
			tasks: [task({ title: "Remember the currency", steps: [step("implement", 29)] })],
			queue: [{ project: "acme/shop", issue: "9", title: "Sort the list" }],
		});

		expect(html).toContain('aria-label="#7 Remember the currency: Implement"');
		expect(html).toContain('aria-label="#9 Sort the list: Up next, on GitHub"');
		expect(html).toContain('aria-label="Up next, 1. Look closer"');
	});

	it("shows what a log says as text, never as markup", () => {
		const events: FactoryEvent[] = [
			started(1, "implement"),
			{ ts: at(2), type: "run.activity", tool: "Bash", summary: "<img src=x>" },
		];
		const html = island({ tasks: [task({ steps: [step("implement", 1)] })] }, [
			{ id: "task-a", events },
		]);

		expect(html).toContain("&lt;img");
		expect(html).not.toContain("<img");
	});

	it("can't replay a day without tasks", () => {
		expect(island({})).toMatch(/<button type="button" disabled="">Replay 24 hours/);
	});

	it("has a sign for the architect only when a task went through it", () => {
		const steps = [step("architect", 1)];

		expect(island({ tasks: [task({ steps })] })).toContain(
			'aria-label="Architect, $0.00. Look closer"',
		);
		expect(island({ tasks: [task()] })).not.toContain("Architect");
	});
});
