import type { Task } from "@mira/contract/api";
import type { Point } from "./iso.tsx";

// Where everything stands on the island. Heights: the yard is 6 below the factory's floor.
export type Spot = { x: number; y: number; z: number };

export const DEPTH = 172;
export const EDGE = DEPTH + 46;
export const WALL = 92;
export const YARD = -6;
export const CRATE = 22;
export const CRATE_HEIGHT = 18;

export const BELT = { y: 98, d: 26, z: 9 };
export const RETURN = { y: 138, d: 18, z: 6 };

export type RoomName = "triage" | "architect" | "implement" | "review" | "pr";
export type Room = { name: RoomName; x: number; w: number; benches: readonly number[] };

export const TRIAGE: Room = { name: "triage", x: 112, w: 128, benches: [118, 178] };
export const IMPLEMENT: Room = { name: "implement", x: 240, w: 190, benches: [246, 308, 370] };
export const REVIEW: Room = { name: "review", x: 430, w: 128, benches: [436, 496] };
export const SHIP: Room = { name: "pr", x: 558, w: 106, benches: [580] };

// Takes over Implement's first bench, so nothing else on the island moves.
export const ARCHITECT: Room = { name: "architect", x: 240, w: 66, benches: [246] };
const SMALL_IMPLEMENT: Room = { name: "implement", x: 306, w: 124, benches: [308, 370] };

export type Rooms = readonly Room[];

const ROOMS: Rooms = [TRIAGE, IMPLEMENT, REVIEW, SHIP];
const ROOMS_WITH_ARCHITECT: Rooms = [TRIAGE, ARCHITECT, SMALL_IMPLEMENT, REVIEW, SHIP];

// Always one of the same two lists, so what is drawn once stays drawn. The architect has a room only where a task
// shown went through it. O(n) in steps over all tasks, on every tick of the clock.
export function roomsFor(tasks: Task[]): Rooms {
	const hasArchitect = tasks.some(({ steps }) => steps.some(({ stage }) => stage === "architect"));

	return hasArchitect ? ROOMS_WITH_ARCHITECT : ROOMS;
}

export const START = TRIAGE.x;
export const END = SHIP.x + SHIP.w;
export const YOU = { x: 682, y: 22, w: 122, d: 128 };
export const TRUCK = { x: 828, y: 54, w: 92, d: 46, z: 14 };

export const BENCH = { y: 32, d: 32, w: 58, z: 15 };
// From a bench's left end to its robot.
export const ROBOT: Point = [39, 22, 0];

export type PlaceName = "queue" | RoomName | "you" | "truck";

type Grid = {
	x: number;
	y: number;
	z: number;
	columns: number;
	rows: number;
	dx: number;
	dy: number;
};

const GRIDS: Record<"queue" | "you" | "truck", Grid> = {
	queue: { x: 21, y: 36, z: -2, columns: 2, rows: 2, dx: 28, dy: 58 },
	you: { x: YOU.x + 12, y: 42, z: YARD, columns: 3, rows: 2, dx: 36, dy: 56 },
	truck: { x: TRUCK.x + 5, y: TRUCK.y + 12, z: TRUCK.z, columns: 3, rows: 1, dx: 28, dy: 0 },
};

// Crates fill a place row by row, then stack.
export function spotIn(place: keyof typeof GRIDS, index: number): Spot {
	const { x, y, z, columns, rows, dx, dy } = GRIDS[place];
	const layer = Math.floor(index / (columns * rows));
	const rest = index % (columns * rows);

	return {
		x: x + (rest % columns) * dx,
		y: y + Math.floor(rest / columns) * dy,
		z: z + layer * CRATE_HEIGHT,
	};
}

// On its own bench, or on the belt in front of the room once every bench is taken.
export function spotAt(room: Room, index: number): Spot {
	const bench = room.benches[index];

	if (bench !== undefined) {
		return { x: bench + 5, y: BENCH.y + 5, z: BENCH.z };
	}

	const waiting = index - room.benches.length;

	return { x: room.x + 8 + waiting * (CRATE + 4), y: BELT.y + 2, z: BELT.z };
}
