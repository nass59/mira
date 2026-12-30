import type { Blueprint } from "@mira/contract/api";
import { describe, expect, it } from "vite-plus/test";
import { aTry, withQa } from "../test-tries.ts";
import {
	type Layout,
	layOut,
	placeMachines,
	QUEUE,
	routeKey,
	STATION_WIDTH,
	TRAY,
	wayBetween,
} from "./layout.ts";

const usual = aTry().blueprint;

// Written as `{ plan: ["build", "end"] }`.
const blueprint = (
	stages: Record<string, string[]>,
	start = Object.keys(stages)[0],
): Blueprint => ({
	isGuess: false,
	start: start ?? null,
	stages: Object.entries(stages).map(([name, to]) => ({ name, to })),
});

const LINE = blueprint({ ping: ["end"] });
const LONG_BRANCH = blueprint({
	plan: ["build"],
	build: ["check"],
	check: ["code", "docs"],
	code: ["test"],
	test: ["ship"],
	docs: ["ship"],
	ship: ["tell"],
	tell: ["end"],
});
const TWO_LOOPS = blueprint({
	plan: ["build"],
	build: ["qa"],
	qa: ["build", "write"],
	write: ["review"],
	review: ["write", "pr"],
	pr: ["end"],
});

const at = ({ stations }: Layout, name: string) => {
	const station = stations.find((one) => one.name === name);

	if (station === undefined) {
		throw new Error(`No station ${name}`);
	}

	return station;
};

const isStraight = (layout: Layout, from: string, to: string) =>
	new Set(layout.routes.get(routeKey(from, to))?.map(({ z }) => z)).size === 1;

describe.each([
	{ name: "the usual stages", of: usual },
	{ name: "one stage", of: LINE },
	{ name: "a long one that branches", of: LONG_BRANCH },
	{ name: "two loops", of: TWO_LOOPS },
	{ name: "a stage beside the end", of: withQa },
	{ name: "a start in the middle", of: blueprint({ a: ["b"], b: ["c"], c: ["a", "end"] }, "b") },
	{
		name: "three branches",
		of: blueprint({ a: ["b", "c", "d"], b: ["e"], c: ["e"], d: ["e"], e: ["end"] }),
	},
	{ name: "a guess that never saw the end", of: blueprint({ a: ["b"], b: [] }) },
])("a machine for $name", ({ of }) => {
	const layout = layOut(of);
	const { stations, routes, belts, area, tray } = layout;

	it("has each stage once, and none in the place of another or of the tray", () => {
		expect(stations.map(({ name }) => name).sort()).toEqual(
			of.stages.map(({ name }) => name).sort(),
		);

		for (const [index, { x, z }] of stations.entries()) {
			const others = [...stations.slice(index + 1), tray];

			expect(
				others.every(
					(other) => Math.abs(other.x - x) >= STATION_WIDTH || Math.abs(other.z - z) >= 5,
				),
			).toBe(true);
		}
	});

	it("has a belt from what is up next to the start, and one that ends in the tray", () => {
		expect(routes.has(routeKey(QUEUE, of.start ?? ""))).toBe(true);
		expect([...routes.keys()].some((key) => key.endsWith(`>${TRAY}`))).toBe(true);
	});

	it("has a belt for each way between two stages", () => {
		const ways = of.stages.flatMap(({ name, to }) =>
			to.filter((next) => next !== "end").map((next) => routeKey(name, next)),
		);

		expect([...routes.keys()]).toEqual(expect.arrayContaining(ways));
	});

	it("never runs a belt through a station it doesn't stop at", () => {
		for (const [key, points] of routes) {
			const passed = stations.filter(
				({ name, x, z }) =>
					!key.split(">").includes(name) &&
					points.some((point, index) => {
						const next = points[index + 1] ?? point;
						const [low, high] = [Math.min(point.x, next.x), Math.max(point.x, next.x)];

						return point.z === z && next.z === z && low < x + 1.5 && high > x - 1.5;
					}),
			);

			expect({ key, passed }).toEqual({ key, passed: [] });
		}
	});

	it("keeps every belt on its deck", () => {
		for (const { x, z } of belts.flatMap(({ points }) => points)) {
			expect(x >= area.x0 && x <= area.x1 && z >= area.z0 && z <= area.z1).toBe(true);
		}
	});
});

describe("a line of stages", () => {
	it("folds in two beyond four stages, with work going back to the left", () => {
		const layout = layOut(
			blueprint({ a: ["b"], b: ["c"], c: ["d"], d: ["e"], e: ["f"], f: ["end"] }),
		);

		expect(layout.stations.map(({ way }) => way)).toEqual([1, 1, 1, -1, -1, -1]);
		expect(at(layout, "d").x).toBe(at(layout, "c").x);
		expect(layout.tray.x).toBeLessThan(at(layout, "f").x);
	});

	it("doesn't fold at four", () => {
		const { stations } = layOut(blueprint({ a: ["b"], b: ["c"], c: ["d"], d: ["end"] }));

		expect(new Set(stations.map(({ z }) => z)).size).toBe(1);
	});

	it("never folds between a branch and where it joins again", () => {
		const layout = layOut(LONG_BRANCH);
		const ways = ["check", "code", "docs", "test", "ship"].map((name) => at(layout, name).way);

		expect(new Set(ways).size).toBe(1);
		expect(at(layout, "docs").z).toBeGreaterThan(at(layout, "code").z);
	});

	it("never folds inside a loop", () => {
		const layout = layOut(TWO_LOOPS);

		expect(at(layout, "build").way).toBe(at(layout, "qa").way);
		expect(at(layout, "write").way).toBe(at(layout, "review").way);
		expect(at(layout, "qa").way).not.toBe(at(layout, "write").way);
	});

	it("stays in one line when it can fold nowhere", () => {
		const { stations } = layOut(
			blueprint({ a: ["b"], b: ["c"], c: ["d"], d: ["e"], e: ["a", "end"] }),
		);

		expect(stations.every(({ way }) => way === 1)).toBe(true);
	});

	it("passes by a stage that some work skips", () => {
		const layout = layOut(usual);

		expect(isStraight(layout, "triage", "architect")).toBe(true);
		expect(isStraight(layout, "triage", "implement")).toBe(false);
	});

	it("has one belt for all work sent back, in front of its stations", () => {
		const layout = layOut(blueprint({ a: ["b"], b: ["a", "c"], c: ["a", "b", "end"] }));
		const fronts = [routeKey("b", "a"), routeKey("c", "a"), routeKey("c", "b")].map((key) =>
			Math.max(...(layout.routes.get(key) ?? []).map(({ z }) => z)),
		);

		expect(new Set(fronts).size).toBe(1);
		expect(fronts[0]).toBeGreaterThan(at(layout, "a").z);
	});

	it("has a deck without stations for a project whose tries never got to a stage", () => {
		const { stations, tray, area } = layOut({ isGuess: true, start: null, stages: [] });

		expect(stations).toEqual([]);
		expect(tray.x).toBeLessThan(area.x1);
	});
});

describe("the way of a crate", () => {
	const layout = layOut(usual);
	const route = (from: string, to: string) => layout.routes.get(routeKey(from, to)) ?? [];

	it("follows the belt to the next stage, also when that is back", () => {
		expect(wayBetween(layout, "triage", "implement", ["triage", "implement"])).toEqual(
			route("triage", "implement"),
		);
		expect(wayBetween(layout, "review", "implement", ["implement", "review", "implement"])).toEqual(
			route("review", "implement"),
		);
	});

	it("goes through the stages it passed since Mira last looked", () => {
		expect(wayBetween(layout, "implement", TRAY, ["implement", "review", "pr"])).toEqual([
			...route("implement", "review"),
			...route("review", "pr").slice(1),
			...route("pr", TRAY).slice(1),
		]);
	});

	it.each([
		{ why: "stops early to ask", from: "triage", to: TRAY, trail: ["triage"] },
		{ why: "starts at Implement", from: QUEUE, to: "implement", trail: ["implement"] },
		{ why: "goes on after you answered", from: TRAY, to: "implement", trail: ["implement"] },
	])("has no belt when it $why", ({ from, to, trail }) => {
		expect(wayBetween(layout, from, to, trail)).toBeNull();
	});
});

describe("the floor", () => {
	it("keeps the machines where they are when a project arrives", () => {
		const areas = [usual, LINE, withQa, TWO_LOOPS, LONG_BRANCH].map((of) => layOut(of).area);
		const before = placeMachines(areas.slice(0, -1));

		expect(placeMachines(areas).slice(0, -1)).toEqual(before);
	});

	it("never puts two machines in one place", () => {
		const areas = [LONG_BRANCH, usual, LINE, withQa, TWO_LOOPS].map((of) => layOut(of).area);
		const decks = placeMachines(areas).map(({ x, z }, index) => {
			const { x0 = 0, x1 = 0, z0 = 0, z1 = 0 } = areas[index] ?? {};

			return { x0: x + x0, x1: x + x1, z0: z + z0, z1: z + z1 };
		});

		for (const [index, a] of decks.entries()) {
			for (const b of decks.slice(index + 1)) {
				expect(a.x1 < b.x0 || b.x1 < a.x0 || a.z1 < b.z0 || b.z1 < a.z0).toBe(true);
			}
		}
	});
});
