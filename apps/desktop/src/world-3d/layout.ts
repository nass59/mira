import type { Blueprint } from "@mira/contract/api";
import { isSentBack } from "@mira/core/blueprint";

// On a machine's deck, seen from above: x goes along the line, z comes towards you.
export type Point = { x: number; z: number };

export type Station = Point & {
	name: string;
	// 1 when work goes to the right here, -1 on the second line of a folded machine.
	way: 1 | -1;
};

export type Belt = { points: Point[]; isReturn: boolean };

export type Area = { x0: number; x1: number; z0: number; z1: number };

export type Layout = {
	stations: Station[];
	belts: Belt[];
	// How a crate goes from one place to the next, by `routeKey`. A way without a route is an exception, for the drone.
	routes: ReadonlyMap<string, Point[]>;
	queue: Point;
	tray: Point;
	// Where the drone at the tray lands.
	pad: Point;
	area: Area;
};

// Places a crate can be at besides a station. No stage is called this.
export const QUEUE = "@queue";
export const TRAY = "@tray";

export const routeKey = (from: string, to: string) => `${from}>${to}`;

export const STATION_WIDTH = 3;

const GAP = 1;
const STEP = STATION_WIDTH + GAP;
// Room for what is up next, before the first station.
const LEAD = 4;
// Beyond this many stages, a line folds in two.
const LONGEST = 4;
// From a row to what runs in front of it: the belt that passes its stations by, and the one for work sent back.
const LANE = 1.9;
const RETURN = 2.2;
const BELT_TO_BELT = 1.5;
// From a row, or a belt in front of it, to the next row, whose machines stand behind it.
const ROW = 5;
const BEHIND_BELT = 3.6;

type Node = { name: string; column: number; row: number };
type Edge = { from: Node; to: Node };

// Where everything of a machine stands, computed from its Blueprint.
// O(stages × ways), about ten of each.
export function layOut(blueprint: Blueprint): Layout {
	const graph = graphOf(blueprint);
	const fold = foldOf(graph);
	const columns = Math.max(0, ...graph.nodes.map(({ column }) => column + 1));
	const lines = [
		graph.nodes.filter(({ column }) => column < fold),
		graph.nodes.filter(({ column }) => column >= fold),
	].filter((line) => line.length > 0);
	const { rows, returns } = depthsOf(lines, graph);
	const lineOf = ({ column }: Node) => (column >= fold ? 1 : 0);
	const xOf = (column: number) =>
		LEAD + STATION_WIDTH / 2 + (column < fold ? column : 2 * fold - 1 - column) * STEP;
	const spotOf = (node: Node): Station => ({
		name: node.name,
		x: xOf(node.column),
		z: rows[lineOf(node)]?.[node.row] ?? 0,
		way: lineOf(node) === 0 ? 1 : -1,
	});
	const last = lines.length - 1;
	const end = columns === 0 ? LEAD - GAP : xOf(columns - 1) + (STATION_WIDTH / 2) * wayOfLine(last);
	const queue: Station = { name: QUEUE, x: LEAD - 0.75, z: 0, way: 1 };
	const tray: Station = {
		name: TRAY,
		x: end + (GAP + 1.6) * wayOfLine(last),
		z: rows[last]?.[0] ?? 0,
		way: wayOfLine(last),
	};
	const pad = { x: tray.x + tray.way * 2.7, z: tray.z };
	const stations = graph.nodes.map(spotOf);
	const ways = waysOf(graph, {
		spotOf,
		queue,
		tray,
		returnOf: (node) => returns[lineOf(node)] ?? 0,
	});
	const belts = [
		// A line starts before its first station, where new work lands.
		{
			points: [
				{ x: -0.1, z: 0 },
				{ x: LEAD, z: 0 },
			],
			isReturn: false,
		},
		...stations.map((station) => ({
			points: [port(station, -1), port(station, 1)],
			isReturn: false,
		})),
		...ways.belts,
	];

	return {
		stations,
		belts,
		routes: ways.routes,
		queue: { x: queue.x, z: queue.z },
		tray: { x: tray.x, z: tray.z },
		pad,
		area: areaOf(stations, belts, tray, pad),
	};
}

const wayOfLine = (line: number) => (line <= 0 ? 1 : -1);

type Graph = {
	nodes: Node[];
	start: Node | undefined;
	forward: Edge[];
	back: Edge[];
	// Where a task's normal way ends.
	last: Node[];
};

// Each stage gets a column by its longest way from the start, and a row. The longest way of all has the first row.
function graphOf(blueprint: Blueprint): Graph {
	const ways = new Map(blueprint.stages.map(({ name, to }) => [name, to]));
	const names = [...ways.keys()];
	const nextOf = (name: string, isBack: boolean) =>
		(ways.get(name) ?? []).filter(
			(next) =>
				next !== name &&
				ways.has(next) &&
				isSentBack({ stage: name, next }, { blueprint }) === isBack,
		);
	const start = blueprint.start !== null && ways.has(blueprint.start) ? blueprint.start : names[0];
	const columns = new Map(names.map((name) => [name, 0]));

	// A way that is not back goes to a later stage, so each column is known before it is used.
	for (const name of names) {
		for (const next of nextOf(name, false)) {
			columns.set(next, Math.max(columns.get(next) ?? 0, (columns.get(name) ?? 0) + 1));
		}
	}

	const main = mainLine(names, start, (name) => nextOf(name, false), ways);
	const nodes = rowsOf(names, columns, main, (name) => nextOf(name, false));
	const nodeOf = new Map(nodes.map((node) => [node.name, node]));
	const edges = (isBack: boolean) =>
		nodes.flatMap((from) =>
			nextOf(from.name, isBack).flatMap((name) => {
				const to = nodeOf.get(name);

				return to === undefined ? [] : [{ from, to }];
			}),
		);
	const final = nodes.filter(({ name }) => nextOf(name, false).length === 0);
	const ending = final.filter(({ name }) => ways.get(name)?.includes("end"));

	return {
		nodes,
		start: nodeOf.get(start ?? ""),
		forward: edges(false),
		back: edges(true),
		// A guess may not have seen the end yet.
		last: ending.length > 0 ? ending : final,
	};
}

type NextOf = (name: string) => string[];

// The way with the most stages. Of two as long, the one that ends the task.
function mainLine(
	names: string[],
	start: string | undefined,
	nextOf: NextOf,
	ways: ReadonlyMap<string, string[]>,
): Set<string> {
	const length = new Map<string, number>();
	const best = new Map<string, string>();

	for (const name of [...names].reverse()) {
		const [next] = nextOf(name).sort((a, b) => (length.get(b) ?? 0) - (length.get(a) ?? 0));
		const ends = ways.get(name)?.includes("end") === true ? 1.5 : 1;

		if (next === undefined) {
			length.set(name, ends);
		} else {
			best.set(name, next);
			length.set(name, 1 + (length.get(next) ?? 0));
		}
	}

	const main = new Set<string>();

	for (let name = start; name !== undefined; name = best.get(name)) {
		main.add(name);
	}

	return main;
}

function rowsOf(
	names: string[],
	columns: ReadonlyMap<string, number>,
	main: ReadonlySet<string>,
	nextOf: NextOf,
): Node[] {
	const placed = new Map<string, Node>();
	const isTaken = (column: number, row: number) =>
		[...placed.values()].some((node) => node.column === column && node.row === row);

	for (const name of names) {
		const column = columns.get(name) ?? 0;
		const before = names.find((other) => nextOf(other).includes(name));
		// A branch stays in its row.
		let row = main.has(name) ? 0 : Math.max(1, placed.get(before ?? "")?.row ?? 1);

		if (row > 0 && isTaken(column, row)) {
			row = 1;

			while (row <= names.length && isTaken(column, row)) {
				row += 1;
			}
		}

		placed.set(name, { name, column, row });
	}

	return [...placed.values()];
}

// The first column of the second line, or Infinity for a machine in one line. It never folds between a branch and where
// it joins again, nor inside a loop.
// ponytail: folds once, so a machine of 15 stages is 8 wide. Fold again once a Blueprint gets there.
function foldOf({ nodes, forward, back, last }: Graph): number {
	const columns = Math.max(0, ...nodes.map(({ column }) => column + 1));

	if (columns <= LONGEST) {
		return Infinity;
	}

	const canFold = (at: number) => {
		const crosses = ({ from, to }: Edge) =>
			Math.min(from.column, to.column) < at && Math.max(from.column, to.column) >= at;
		const [only, ...others] = forward.filter(crosses);

		return (
			only !== undefined &&
			others.length === 0 &&
			only.from.row === 0 &&
			only.to.row === 0 &&
			!back.some(crosses) &&
			last.every(({ column }) => column >= at)
		);
	};

	const widthAt = (at: number) => Math.max(at, columns - at);
	const [best = Infinity] = Array.from({ length: columns - 1 }, (_, index) => index + 1)
		.filter(canFold)
		.sort((a, b) => widthAt(a) - widthAt(b) || b - a);

	return best;
}

// Whether a stage stands in the way along a row, between two columns.
const isBlocked = (nodes: Node[], row: number, from: number, to: number) =>
	nodes.some((node) => node.row === row && node.column > from && node.column < to);

// It has no free row to go along, so it takes the belt in front of the one it starts from.
const needsLane = (nodes: Node[], { from, to }: Edge) =>
	isBlocked(nodes, from.row, from.column, to.column) &&
	(from.row === to.row || isBlocked(nodes, to.row, from.column, to.column));

const edgesWithEnds = ({ nodes, start, forward, last }: Graph): Edge[] => {
	const columns = Math.max(0, ...nodes.map(({ column }) => column + 1));

	return [
		...(start === undefined ? [] : [{ from: { name: QUEUE, column: -1, row: 0 }, to: start }]),
		...forward,
		...last.map((from) => ({ from, to: { name: TRAY, column: columns, row: 0 } })),
	];
};

// How far forward each row of each line stands, and the belt for work sent back in front of each line.
function depthsOf(lines: Node[][], graph: Graph): { rows: number[][]; returns: number[] } {
	const lanes = edgesWithEnds(graph).filter((edge) => needsLane(graph.nodes, edge));
	const rows: number[][] = [];
	const returns: number[] = [];
	let z = 0;

	for (const line of lines) {
		const depths: number[] = [];
		let front = z;

		for (let row = 0; row <= Math.max(...line.map((node) => node.row)); row += 1) {
			const hasLane = lanes.some(({ from }) => from.row === row && isOnLine(from, line));

			depths.push(z);
			front = z + (hasLane ? LANE + BELT_TO_BELT : RETURN);
			z += hasLane ? LANE + BEHIND_BELT : ROW;
		}

		rows.push(depths);
		returns.push(front);

		if (graph.back.some(({ from }) => line.includes(from))) {
			z = front + BEHIND_BELT;
		}
	}

	return { rows, returns };
}

// What is up next is on the first line.
const isOnLine = (node: Node, line: Node[]) =>
	line.includes(node) || (node.name === QUEUE && line.some(({ column }) => column === 0));

const before = ({ x, way }: Station) => x - way * (STATION_WIDTH / 2 + GAP / 2);
const after = ({ x, way }: Station) => x + way * (STATION_WIDTH / 2 + GAP / 2);
const port = ({ x, z, way }: Station, side: 1 | -1): Point => ({
	x: x + side * way * (STATION_WIDTH / 2),
	z,
});

type Spots = {
	spotOf: (node: Node) => Station;
	queue: Station;
	tray: Station;
	returnOf: (node: Node) => number;
};

function waysOf(graph: Graph, { spotOf, queue, tray, returnOf }: Spots) {
	const routes = new Map<string, Point[]>();
	const belts: Belt[] = [];
	const stationOf = (node: Node) =>
		node.name === QUEUE ? queue : node.name === TRAY ? tray : spotOf(node);

	for (const edge of edgesWithEnds(graph)) {
		const [from, to] = [stationOf(edge.from), stationOf(edge.to)];
		const corners = cornersOf(graph.nodes, edge, from, to);
		const start = edge.from.name === QUEUE ? { x: LEAD, z: 0 } : port(from, 1);
		const stop = edge.to.name === TRAY ? { x: to.x - to.way * 1.3, z: to.z } : port(to, -1);

		routes.set(routeKey(from.name, to.name), [from, ...corners, to].map(pointOf));

		if (start.x !== stop.x || start.z !== stop.z) {
			belts.push({ points: [start, ...corners, stop], isReturn: false });
		}
	}

	for (const { from, to } of graph.back) {
		const [source, target] = [spotOf(from), spotOf(to)];
		const z = returnOf(from);

		routes.set(routeKey(from.name, to.name), [
			pointOf(source),
			{ x: after(source), z: source.z },
			{ x: after(source), z },
			{ x: before(target), z },
			{ x: before(target), z: target.z },
			pointOf(target),
		]);
	}

	return { routes, belts: [...belts, ...returnBelts(graph.back, spotOf, returnOf)] };
}

const pointOf = ({ x, z }: Point): Point => ({ x, z });

// Where a belt turns between two stations.
function cornersOf(nodes: Node[], edge: Edge, from: Station, to: Station): Point[] {
	if (from.way !== to.way) {
		const x = from.x + STATION_WIDTH / 2 + GAP + 0.9;

		return [
			{ x, z: from.z },
			{ x, z: to.z },
		];
	}

	const [leaves, arrives] = [after(from), before(to)];

	if (needsLane(nodes, edge)) {
		return [
			{ x: leaves, z: from.z },
			{ x: leaves, z: from.z + LANE },
			{ x: arrives, z: from.z + LANE },
			{ x: arrives, z: to.z },
		];
	}

	if (from.z === to.z) {
		return [];
	}

	const x = isBlocked(nodes, edge.from.row, edge.from.column, edge.to.column) ? leaves : arrives;

	return [
		{ x, z: from.z },
		{ x, z: to.z },
	];
}

// One belt per line for all work sent back, and a short one for each other stage that it starts from or leads to.
function returnBelts(
	back: Edge[],
	spotOf: (node: Node) => Station,
	returnOf: (node: Node) => number,
): Belt[] {
	return [...new Set(back.map(({ from }) => returnOf(from)))].flatMap((z) => {
		const mine = back.filter(({ from }) => returnOf(from) === z);
		const ends = (nodes: Node[], xOf: (station: Station) => number) =>
			[...new Set(nodes)]
				.sort((a, b) => a.column - b.column)
				.map((node) => ({ x: xOf(spotOf(node)), z: spotOf(node).z + 0.5 }));
		const sources = ends(
			mine.map(({ from }) => from),
			after,
		);
		const targets = ends(
			mine.map(({ to }) => to),
			before,
		);
		const [source, target] = [sources.at(-1), targets.at(0)];

		if (source === undefined || target === undefined) {
			return [];
		}

		return [
			[source, { x: source.x, z }, { x: target.x, z }, target],
			...sources.slice(0, -1).map((point) => [point, { x: point.x, z }]),
			...targets.slice(1).map((point) => [{ x: point.x, z }, point]),
		].map((points) => ({ points, isReturn: true }));
	});
}

// The deck under all of it.
function areaOf(stations: Station[], belts: Belt[], tray: Point, pad: Point): Area {
	const around = (points: Point[], side: number, back: number, front: number): Area[] =>
		points.map(({ x, z }) => ({ x0: x - side, x1: x + side, z0: z - back, z1: z + front }));
	const areas = [
		...around(stations, STATION_WIDTH / 2 + 0.3, 3, 1.5),
		...around(
			belts.flatMap(({ points }) => points),
			0.9,
			0.9,
			0.9,
		),
		...around([tray], 1.7, 3, 2.3),
		...around([pad], 1.3, 1.3, 1.3),
		{ x0: -0.4, x1: 0, z0: -3, z1: 1.5 },
	];

	return {
		x0: Math.min(...areas.map(({ x0 }) => x0)),
		x1: Math.max(...areas.map(({ x1 }) => x1)),
		z0: Math.min(...areas.map(({ z0 }) => z0)),
		z1: Math.max(...areas.map(({ z1 }) => z1)),
	};
}

// The belts a crate takes between two places of a machine. `trail` has the stages its try went through, since it may
// have passed several since Mira last looked. Null when no belt goes there, so the drone takes it.
export function wayBetween(
	{ routes }: Layout,
	from: string,
	to: string,
	trail: string[],
): Point[] | null {
	const stages = trail.filter((stage, index) => stage !== trail[index - 1]);
	const places = to === TRAY ? [...stages, TRAY] : stages;
	// A crate sent back is twice at the same station, and it comes from the last time.
	const passed = places.slice(0, -1).lastIndexOf(from);
	const hops = [from, ...places.slice(passed + 1)];
	const parts = hops.slice(1).map((place, index) => routes.get(routeKey(hops[index] ?? "", place)));

	if (hops.at(-1) !== to || parts.length === 0) {
		return null;
	}

	return parts.reduce<Point[] | null>(
		(way, part, index) =>
			way === null || part === undefined ? null : [...way, ...part.slice(index === 0 ? 0 : 1)],
		[],
	);
}

// The middle of each machine on the floor, in the order given: side by side, then on a next row. A new one at the end
// moves no other.
export function placeMachines(areas: Area[]): Point[] {
	let [x, z, deepest] = [0, 0, 0];

	return areas.map(({ x0, x1, z0, z1 }) => {
		const [width, depth] = [x1 - x0, z1 - z0];

		if (x > 0 && x + width > FLOOR_WIDTH) {
			z += deepest + AISLE.along;
			[x, deepest] = [0, 0];
		}

		// Of the deck's own zero, from the corner of its area.
		const origin = { x: x - x0, z: z - z0 };

		x += width + AISLE.across;
		deepest = Math.max(deepest, depth);

		return origin;
	});
}

// Two machines of the usual stages.
const FLOOR_WIDTH = 60;
const AISLE = { across: 3.5, along: 6 };
