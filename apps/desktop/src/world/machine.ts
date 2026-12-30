import {
	AdditiveBlending,
	BoxGeometry,
	type CanvasTexture,
	Color,
	Group,
	Mesh,
	MeshBasicMaterial,
	PlaneGeometry,
	TorusGeometry,
	type Vector3,
} from "three";
import { projectName } from "../format.ts";
import { stageName } from "../task-view.ts";
import { cratesAt, type Machine } from "./floor.ts";
import { type Layout, type Point, QUEUE, type Station, STATION_WIDTH, TRAY } from "./layout.ts";
import {
	createDrone,
	createRobot,
	type DroneBody,
	lookOf,
	type Move,
	type Robot,
} from "./looks.ts";
import { at, band, box, drum, painted, pipe, rounded } from "./pieces.ts";
import { COLOURS, hot, type Materials, type SteelKit, steelKit } from "./steel.ts";

// How high a deck stands above the floor, and the top of a belt above the deck.
export const DECK = 1.9;
export const BELT = 0.12;

// What a click can hit.
export type Target = { project: string; station?: string; crate?: string };

type StationParts = {
	station: Station;
	light: MeshBasicMaterial;
	glow: Mesh;
	robot: Robot;
	move: Move;
	isOn: boolean;
};

export type MachineParts = {
	project: string;
	layout: Layout;
	// Its zero is that of its layout.
	group: Group;
	// Boxes around what a click can hit. They are never drawn.
	targets: Mesh[];
	// The corners the camera must show: of all of it, and of each station.
	corners: Vector3[];
	cornersOf: ReadonlyMap<string, Vector3[]>;
	// Where a label hangs, by place. The machine's own is under "".
	labels: ReadonlyMap<string, Vector3>;
	// Brings new work, and takes what leaves.
	bringer: DroneBody;
	taker: DroneBody;
	// Places that shine on what is around them.
	lamps: () => { place: Vector3; colour: string }[];
	show: (machine: Machine) => void;
	isAtWork: () => boolean;
	// `power` goes from 0, off, to 1. Without motion, no time passes and its light changes at once. Says whether its
	// light still changes.
	tick: (time: number, passed: number, power: number, isStill: boolean) => boolean;
};

export type Paint = { colour: string; letters: string };

export function buildMachine(
	{ project, layout }: Machine,
	{ x, z }: Point,
	{ colour, letters }: Paint,
	materials: Materials,
	halo: CanvasTexture,
): MachineParts {
	const group = new Group();
	const strips = new MeshBasicMaterial({ vertexColors: true });
	const kit = steelKit(materials, colour, strips);
	const sign = signOf(project, letters, colour, layout);
	const tray = trayOf(kit, layout.tray, halo);

	const marks: Vector3[] = [];

	putDeck(kit, layout);
	putPad(kit, layout.pad);

	for (const { points } of layout.belts) {
		putBelt(kit, points, marks);
	}

	const stations = layout.stations.map((station) =>
		buildStation(station, kit, colour, materials, strips, halo, group),
	);
	const bringer = createDrone(colour, materials, strips);
	const taker = createDrone(colour, materials, strips);

	group.add(kit.finish(), sign, tray.group);
	group.position.set(x, DECK, z);
	group.updateMatrixWorld(true);

	const world = (point: Point, y = 0) => at(point.x + x, y + DECK, point.z + z);
	let current: Machine | undefined;
	let glow = 1;

	return {
		project,
		layout,
		group,
		bringer,
		taker,
		targets: targetsOf(project, layout, world),
		...cornersIn(layout, world),
		labels: new Map([
			["", world({ x: layout.queue.x + 0.2, z: -1.4 }, 2.5)],
			[QUEUE, world({ x: layout.queue.x - 1.2, z: 0 }, 1.6)],
			[TRAY, world(layout.tray, 1.9)],
			...layout.stations.map(
				(station) => [station.name, world({ x: station.x, z: station.z - 1.2 }, 3.35)] as const,
			),
		]),
		lamps: () => [
			...stations
				.filter(({ isOn }) => isOn)
				.map(({ station }) => ({
					place: world({ x: station.x + 0.3, z: station.z - 0.6 }, 2),
					colour: COLOURS.running,
				})),
			...(tray.isLit() ? [{ place: world(layout.tray, 1.6), colour: COLOURS.waiting }] : []),
		],
		isAtWork: () => stations.some(({ isOn }) => isOn),
		show(machine) {
			current = machine;
			tray.light(cratesAt(machine, TRAY).length > 0);

			for (const parts of stations) {
				showWork(
					parts,
					cratesAt(machine, parts.station.name).some(({ isAtWork }) => isAtWork),
				);
			}
		},
		tick(time, passed, power, isStill) {
			// A quiet machine keeps a faint glow, so it differs from one that is off.
			const wanted = power * (current?.crates.length === 0 ? 0.22 : 1);

			const isDone = isStill || Math.abs(wanted - glow) < 0.005;

			glow = isDone ? wanted : glow + (wanted - glow) * Math.min(1, passed * 3);
			strips.color.setScalar(0.03 + glow * 0.97);
			sign.material.color.setScalar(0.35 + power * 0.65);

			for (const { station, robot, move, isOn } of stations) {
				move(time + station.x, isOn, passed);
				robot.group.position.y = isOn ? Math.abs(Math.sin(time * 5 + station.x)) * 0.06 : 0;
			}

			return !isDone;
		},
	};
}

function showWork(parts: StationParts, isOn: boolean): void {
	parts.isOn = isOn;
	parts.glow.visible = isOn;
	parts.light.color.copy(isOn ? hot(COLOURS.running, 2.6) : new Color(COLOURS.shade));
	parts.robot.eyes.color.copy(isOn ? hot(COLOURS.eyes, 1.8) : new Color(COLOURS.noEyes));
}

function buildStation(
	station: Station,
	kit: SteelKit,
	colour: string,
	materials: Materials,
	strips: MeshBasicMaterial,
	halo: CanvasTexture,
	into: Group,
): StationParts {
	const { name, x, z } = station;
	const light = new MeshBasicMaterial({ color: COLOURS.shade });
	const look = lookOf(name, kit.from([x, 0, z]), colour, materials, light, strips);
	const robot = createRobot(colour, materials, strips);
	const glow = haloOn(halo, COLOURS.running, 4.4, 4.6);
	const stand = new Group();

	look.group.position.set(x, 0, z);
	glow.position.set(x, 0.035, z - 0.5);
	stand.position.set(x - 1.05, 0, z - 0.95);
	stand.rotation.y = 0.75;
	stand.scale.setScalar(0.95);
	stand.add(robot.group);

	for (const side of [-0.76, 0.76]) {
		const bar = new Mesh(box(STATION_WIDTH - 0.5, 0.07, 0.1, 0.03), light);

		bar.position.set(x, 0.09, z + side);
		into.add(bar);
	}

	into.add(look.group, glow, stand, plateOf(station));

	return { station, light, glow, robot, move: look.move, isOn: false };
}

// The steel block a machine stands on.
function putDeck({ put }: SteelKit, { area: { x0, x1, z0, z1 } }: Layout): void {
	const [width, depth] = [x1 - x0, z1 - z0];
	const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
	const across = Math.max(1, Math.round(width / 3));
	const along = Math.max(1, Math.round(depth / 2.4));
	const [tileWidth, tileDepth] = [(width - 0.5) / across, (depth - 0.5) / along];

	put("body", box(width, 1.5, depth, 0.3), [x, -0.87, z]);
	put("shade", box(width - 0.7, 0.5, depth - 0.7, 0.1), [x, 0.22 - DECK, z]);

	for (let a = 0; a < across; a += 1) {
		for (let b = 0; b < along; b += 1) {
			// Plates of one piece of steel are never quite alike.
			const colour = new Color(COLOURS.deck).offsetHSL(0, 0, ((a * 5 + b * 3) % 4) * 0.022 - 0.03);
			const place = [
				x0 + 0.25 + tileWidth * (a + 0.5),
				-0.07,
				z0 + 0.25 + tileDepth * (b + 0.5),
			] as const;

			put("deck", box(tileWidth - 0.05, 0.12, tileDepth - 0.05, 0.05), [...place], { colour });
		}
	}

	for (let index = 0; index < 3; index += 1) {
		put("power", box(0.13, 0.62, 0.05, 0.03), [x1 - 1.5 + index * 0.34, -0.85, z1 + 0.01]);
	}

	const handle = [
		at(0, -0.35, 0),
		at(0.42, -0.35, 0),
		at(0.5, 0, 0),
		at(0.42, 0.35, 0),
		at(0, 0.35, 0),
	];

	for (const side of [-0.84, 0.84]) {
		put("metal", pipe(handle, 0.075), [x1 - 0.02, -0.9, z + side]);
	}

	for (let index = 0; index < 6; index += 1) {
		put("shade", box(0.05, 0.1, 1.5, 0.02), [x1 + 0.005, -0.6 - index * 0.16, z0 + 1.4]);
	}

	for (const cornerX of [x0 + 0.4, x1 - 0.4]) {
		for (const cornerZ of [z0 + 0.4, z1 - 0.4]) {
			put("metal", drum(0.09, 0.09, 0.05, 16), [cornerX, 0, cornerZ]);
		}
	}
}

// A ring to land on.
function putPad({ put }: SteelKit, { x, z }: Point): void {
	put("shade", drum(1.05, 1.05, 0.04), [x, 0.01, z]);
	put("metal", new TorusGeometry(1.05, 0.04, 10, 48), [x, 0.03, z], { tilt: Math.PI / 2 });
}

// Along its corners, with marks that point the way it runs. `marks` has those of all belts, since belts that meet share
// a part, and it needs them once.
function putBelt({ put }: SteelKit, corners: Point[], marks: Vector3[]): void {
	const line = rounded(corners.map(({ x, z }) => at(x, 0, z)));

	put("metal", band(line, 1.28, 0.08), [0, 0.06, 0]);
	put("shade", band(line, 1.06, 0.06), [0, 0.1, 0]);

	for (let index = 2; index < line.length - 1; index += 4) {
		const [from, to] = [line[index], line[index + 1]];

		if (from === undefined || to === undefined) {
			break;
		}

		if (marks.some((mark) => mark.distanceTo(from) < 0.7)) {
			continue;
		}

		marks.push(from);

		const turn = Math.atan2(from.z - to.z, to.x - from.x);

		for (const side of [-1, 1]) {
			const offset = at(0, 0, side * 0.1).applyAxisAngle(at(0, 1, 0), turn);

			put("metal", box(0.28, 0.02, 0.06, 0.01), [from.x + offset.x, 0.115, from.z + offset.z], {
				turn: turn + side * 0.75,
			});
		}
	}
}

// Glows orange, only while something is in it.
function trayOf({ put }: SteelKit, { x, z }: Point, halo: CanvasTexture) {
	const group = new Group();
	const lip = new MeshBasicMaterial({ color: COLOURS.metal });
	const glow = haloOn(halo, COLOURS.waiting, 5, 6.4);
	let isLit = false;

	put("shade", box(2.5, 0.14, 4, 0.06), [x, 0.06, z]);
	glow.position.y = 0.03;
	glow.visible = false;

	for (const side of [-1, 1]) {
		group.add(
			new Mesh(box(2.6, 0.3, 0.13, 0.06).translate(0, 0.16, side * 2), lip),
			new Mesh(box(0.13, 0.3, 4.1, 0.06).translate(side * 1.26, 0.16, 0), lip),
		);
	}

	group.add(glow);
	group.position.set(x, 0, z);

	return {
		group,
		isLit: () => isLit,
		light(next: boolean) {
			isLit = next;
			glow.visible = next;
			lip.color.copy(next ? hot(COLOURS.waiting, 2) : hot(COLOURS.metal, 0.3));
		},
	};
}

function haloOn(map: CanvasTexture, colour: string, width: number, depth: number) {
	const mesh = new Mesh(
		new PlaneGeometry(width, depth).rotateX(-Math.PI / 2),
		new MeshBasicMaterial({
			// Shared by all of them, so `disposeOf` must not free it.
			alphaMap: map,
			color: colour,
			transparent: true,
			opacity: 0.6,
			depthWrite: false,
			blending: AdditiveBlending,
		}),
	);

	mesh.renderOrder = 1;

	return mesh;
}

// White in the middle, and nothing at the edge.
export const createHalo = () =>
	painted(128, 128, (pen) => {
		const shine = pen.createRadialGradient(64, 64, 0, 64, 64, 64);

		shine.addColorStop(0, "#fff");
		shine.addColorStop(0.45, "#595959");
		shine.addColorStop(1, "#000");
		pen.fillStyle = shine;
		pen.fillRect(0, 0, 128, 128);
	});

export const FONT = "system-ui, sans-serif";

// The stage's name, on the ground in front of its machine.
function plateOf({ name, x, z }: Station): Mesh {
	const map = painted(560, 112, (pen, width, height) => {
		pen.fillStyle = "rgb(10 11 14 / .92)";
		pen.beginPath();
		pen.roundRect(0, 0, width, height, 56);
		pen.fill();
		pen.fillStyle = "#f5f5f6";
		pen.font = `650 64px ${FONT}`;
		pen.textAlign = "center";
		pen.textBaseline = "middle";
		pen.fillText(stageName(name), width / 2, height / 2 + 5, width - 50);
	});
	const plate = new Mesh(
		new PlaneGeometry(2.3, 0.46).rotateX(-Math.PI / 2 + 0.5),
		new MeshBasicMaterial({ transparent: true, map }),
	);

	// The gate of the pull request stands on its right.
	plate.position.set(name === "pr" ? x - 0.75 : x, 0.28, z + 1.02);

	return plate;
}

// The project's name, on the front of the deck.
function signOf(
	project: string,
	letters: string,
	colour: string,
	{ area: { x0, x1, z1 } }: Layout,
) {
	const [length, height] = [Math.min(8, x1 - x0 - 3), 0.95];
	const map = painted(Math.round((length / height) * 160), 160, (pen, width) => {
		pen.fillStyle = colour;
		pen.beginPath();
		pen.roundRect(4, 14, 132, 132, 34);
		pen.fill();
		pen.textBaseline = "middle";
		pen.textAlign = "center";
		pen.fillStyle = "#fff";
		pen.font = `800 ${letters.length > 1 ? 72 : 96}px ${FONT}`;
		pen.fillText(letters, 70, 86);
		pen.textAlign = "start";
		pen.font = `720 116px ${FONT}`;
		pen.fillText(projectName(project), 166, 84, width - 170);
	});
	const sign = new Mesh(
		new PlaneGeometry(length, height),
		new MeshBasicMaterial({ transparent: true, map }),
	);

	sign.position.set(x0 + length / 2 + 1.1, -0.87, z1 + 0.02);

	return sign;
}

type ToWorld = (point: Point, y?: number) => Vector3;

function targetsOf(project: string, { stations, area }: Layout, world: ToWorld): Mesh[] {
	const { x0, x1, z0, z1 } = area;
	const deck = new Mesh(new BoxGeometry(x1 - x0, 1.6, z1 - z0));
	const target = (mesh: Mesh, place: Vector3, data: Target) => {
		mesh.position.copy(place);
		mesh.updateMatrixWorld();
		mesh.userData = data;

		return mesh;
	};

	return [
		target(deck, world({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, -0.8), { project }),
		...stations.map(({ name, x, z }) =>
			target(new Mesh(new BoxGeometry(STATION_WIDTH, 3, 4)), world({ x, z: z - 0.8 }, 1.5), {
				project,
				station: name,
			}),
		),
	];
}

function cornersIn({ stations, area, tray }: Layout, world: ToWorld) {
	const cornersOf = new Map(
		stations.map(({ name, x, z }) => [
			name,
			[-1, 1].flatMap((side) => [
				world({ x: x + (side * STATION_WIDTH) / 2, z: z + 1.3 }),
				world({ x: x + (side * STATION_WIDTH) / 2, z: z - 2.4 }, 3.1),
			]),
		]),
	);
	const { x0, x1, z0, z1 } = area;
	const corners = [
		...[...cornersOf.values()].flat(),
		world({ x: x0, z: z1 }, -DECK),
		world({ x: x1, z: z1 }, -DECK),
		world({ x: x0, z: z0 }),
		world({ x: x1, z: z0 }),
		// The drone above the tray.
		world({ x: tray.x, z: tray.z - 2 }, 5),
	];

	return { corners, cornersOf };
}
