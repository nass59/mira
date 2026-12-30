import { type Curve, Group, Mesh, MeshPhysicalMaterial, type Vector3 } from "three";
import type { Crate, Machine } from "./floor.ts";
import { type Point, TRAY, wayBetween } from "./layout.ts";
import type { DroneBody } from "./looks.ts";
import { BELT, DECK, FONT, type MachineParts, type Target } from "./machine.ts";
import { at, box, curveOf, disposeOf, painted, rounded } from "./pieces.ts";

const CRATE = { width: 0.95, height: 0.85 };
// The drone's middle, above that of the crate it holds.
const HOLD = 1.32;
// Units a second.
const BELT_SPEED = 3.2;
const DRONE_SPEED = 7;
const SHRINK_SECONDS = 0.6;
// Beyond these layers, only the label counts them.
const LAYERS = 3;
const SKY = at(-13, 15, -7);

// One way of a crate: along a belt, or under a drone, which gets there first.
type Leg = { drone: Drone | null; curve: () => Curve<Vector3>; isLast: boolean };

type Rider = {
	mesh: Mesh;
	crate: Crate;
	rest: Vector3;
	legs: Leg[];
	// On the first of its legs, with how much of it is done, from 0 to 1.
	ride: { curve: Curve<Vector3>; time: number; done: number } | null;
	// Seconds until it is gone, once it left the floor for another reason than a merge.
	fades: number | null;
};

type Drone = {
	body: DroneBody;
	hover: Vector3;
	pad: Vector3;
	isGrounded: boolean;
	// The crate it goes to or holds.
	rider: Rider | null;
	fetch: { curve: Curve<Vector3>; time: number; done: number } | null;
};

export type Traffic = {
	group: Group;
	// Crates a click can hit.
	targets: () => Mesh[];
	show: (machine: Machine, isOn: boolean) => void;
	tick: (time: number, passed: number) => void;
	dispose: () => void;
};

// Moves the crates of one machine. The first ones it is shown are already in their places.
export function createTraffic(
	parts: MachineParts,
	colour: string,
	isStill: () => boolean,
): Traffic {
	const { layout } = parts;
	const group = new Group();
	const riders = new Map<string, Rider>();
	const gone = new Set<Rider>();
	const world = ({ x, z }: Point, y: number) =>
		at(x + parts.group.position.x, y + DECK, z + parts.group.position.z);
	const bringer = droneAt(
		parts.bringer,
		world({ x: layout.queue.x - 1.6, z: -1.9 }, 3.6),
		world({ x: layout.queue.x - 1.6, z: -1.9 }, 0.35),
	);
	const taker = droneAt(
		parts.taker,
		world({ x: layout.tray.x + 0.4, z: layout.tray.z - 2 }, 3.9),
		world(layout.pad, 0.35),
	);
	let isFirst = true;

	group.add(parts.bringer.group, parts.taker.group);

	function restOf({ place, slot }: Crate): Vector3 {
		const layer = Math.min(LAYERS, Math.floor(slot / 3));
		const y = BELT + CRATE.height / 2 + layer * (CRATE.height + 0.02);
		const nth = slot % 3;

		if (place === TRAY) {
			return world({ x: layout.tray.x, z: layout.tray.z + (nth - 1) * 1.3 }, y);
		}

		const station = layout.stations.find(({ name }) => name === place);

		return station === undefined
			? world({ x: layout.queue.x - nth * 1.2, z: layout.queue.z }, y)
			: world({ x: station.x + ([0, -1, 1][nth] ?? 0), z: station.z }, y);
	}

	function legBetween(rider: Rider, from: Crate, to: Crate): Leg {
		const way = wayBetween(layout, from.place, to.place, to.trail);

		if (way === null) {
			// What stops early goes with the drone at the tray. The rest is a start.
			return flight(to.place === TRAY ? taker : bringer, rider, () => rider.rest);
		}

		return {
			drone: null,
			isLast: false,
			curve() {
				const y = BELT + CRATE.height / 2;
				const line = rounded(way.map((point) => world(point, y)));

				return curveOf([rider.mesh.position.clone(), ...line.slice(1, -1), rider.rest]);
			},
		};
	}

	function add(crate: Crate): Rider {
		const mesh = crateOf(crate, colour);
		const rider: Rider = { mesh, crate, rest: restOf(crate), legs: [], ride: null, fades: null };

		mesh.userData = { project: parts.project, crate: crate.key } satisfies Target;
		mesh.position.copy(rider.rest);
		group.add(mesh);
		riders.set(crate.key, rider);

		if (!isFirst && !isStill()) {
			mesh.position.copy(bringer.hover).add(SKY);
			rider.legs.push(flight(bringer, rider, () => rider.rest));
		}

		return rider;
	}

	function leave(rider: Rider, isMerged: boolean): void {
		riders.delete(rider.crate.key);

		if (isStill()) {
			remove(rider);

			return;
		}

		gone.add(rider);

		if (isMerged) {
			const away = taker.hover.clone().add(at(-SKY.x, SKY.y, SKY.z));

			rider.legs.push({ ...flight(taker, rider, () => away), isLast: true });
		} else {
			rider.fades = SHRINK_SECONDS;
		}
	}

	function remove(rider: Rider): void {
		for (const drone of [bringer, taker]) {
			if (drone.rider === rider) {
				drone.rider = null;
				drone.fetch = null;
			}
		}

		gone.delete(rider);
		group.remove(rider.mesh);
		disposeOf(rider.mesh, new Set());
	}

	function show({ crates, merged, isAtLimit }: Machine, isOn: boolean): void {
		const keys = new Set(crates.map(({ key }) => key));

		for (const [key, rider] of riders) {
			if (!keys.has(key)) {
				leave(rider, merged.has(key));
			}
		}

		for (const crate of crates) {
			const rider = riders.get(crate.key) ?? add(crate);
			const before = rider.crate;

			rider.crate = crate;
			rider.rest = restOf(crate);
			rider.mesh.visible = crate.slot < LAYERS * 3;

			if (before.place !== crate.place && !isStill()) {
				rider.legs.push(legBetween(rider, before, crate));
			}
		}

		// Work that runs goes on after a day's limit, but no new work comes.
		bringer.isGrounded = !isOn || isAtLimit;
		taker.isGrounded = !isOn;
		isFirst = false;
	}

	return {
		group,
		targets: () => [...riders.values()].map(({ mesh }) => mesh),
		show,
		tick(time, passed) {
			for (const rider of [...riders.values(), ...gone]) {
				if (rider.fades !== null) {
					rider.fades -= passed;
					rider.mesh.scale.setScalar(Math.max(0.001, rider.fades / SHRINK_SECONDS));
				}

				if (rider.fades !== null && rider.fades <= 0) {
					remove(rider);
				} else if (moveRider(rider, passed, isStill())) {
					remove(rider);
				}
			}

			for (const drone of [bringer, taker]) {
				moveDrone(drone, time, passed, isStill());
			}
		},
		dispose() {
			for (const rider of [...riders.values(), ...gone]) {
				remove(rider);
			}
		},
	};
}

const droneAt = (body: DroneBody, hover: Vector3, pad: Vector3): Drone => {
	body.group.position.copy(hover);

	return { body, hover, pad, isGrounded: false, rider: null, fetch: null };
};

const flight = (drone: Drone, { mesh }: Rider, to: () => Vector3): Leg => ({
	drone,
	isLast: false,
	curve: () => over(mesh.position, to()),
});

// Up, across, and down again.
function over(from: Vector3, to: Vector3): Curve<Vector3> {
	const top = Math.max(from.y, to.y) + 1.6;
	const lift = (share: number) => from.clone().lerp(to, share).setY(top);

	return curveOf([from.clone(), lift(0.25), lift(0.75), to.clone()]);
}

const timed = (curve: Curve<Vector3>, speed: number) => ({
	curve,
	time: Math.max(0.9, curve.getLength() / speed),
	done: 0,
});

const ease = (share: number) => share * share * (3 - 2 * share);

// Returns whether it has left for good.
function moveRider(rider: Rider, passed: number, isStill: boolean): boolean {
	const [leg] = rider.legs;

	if (isStill || leg === undefined) {
		// The others move up when the first one leaves.
		rider.mesh.position.lerp(rider.rest, isStill ? 1 : 1 - Math.exp(-6 * passed));
		rider.legs = [];

		return isStill && leg?.isLast === true;
	}

	if (rider.ride === null) {
		if (leg.drone !== null && !isHeldBy(leg.drone, rider)) {
			return false;
		}

		rider.ride = timed(leg.curve(), leg.drone === null ? BELT_SPEED : DRONE_SPEED);
	}

	rider.ride.done = Math.min(1, rider.ride.done + passed / rider.ride.time);
	rider.ride.curve.getPointAt(ease(rider.ride.done), rider.mesh.position);

	if (rider.ride.done < 1) {
		return false;
	}

	if (leg.drone !== null) {
		leg.drone.rider = null;
	}

	rider.ride = null;
	rider.legs.shift();

	return leg.isLast;
}

// Asks a free drone to come, and says once it is there.
function isHeldBy(drone: Drone, rider: Rider): boolean {
	if (drone.rider === null) {
		const above = rider.mesh.position.clone().add(at(0, HOLD, 0));

		drone.rider = rider;
		drone.fetch = timed(over(drone.body.group.position, above), DRONE_SPEED * 1.4);
	}

	return drone.rider === rider && drone.fetch === null;
}

function moveDrone(drone: Drone, time: number, passed: number, isStill: boolean): void {
	const { body, rider, fetch, hover, pad, isGrounded } = drone;
	const { position } = body.group;

	if (isStill) {
		drone.rider = null;
		drone.fetch = null;
		position.copy(isGrounded ? pad : hover);

		return;
	}

	if (fetch !== null) {
		fetch.done = Math.min(1, fetch.done + passed / fetch.time);
		fetch.curve.getPointAt(ease(fetch.done), position);
		drone.fetch = fetch.done < 1 ? fetch : null;
	} else if (rider !== null) {
		position.copy(rider.mesh.position).add(at(0, HOLD, 0));
	} else {
		const bob = isGrounded ? 0 : Math.sin(time * 1.3 + hover.x) * 0.1;
		const goal = (isGrounded ? pad : hover).clone().add(at(0, bob, 0));

		position.lerp(goal, 1 - Math.exp(-2 * passed));
	}

	if (rider !== null || !isGrounded || position.distanceTo(pad) > 0.1) {
		body.spin(passed);
	}
}

function crateOf({ issue }: Crate, colour: string): Mesh {
	const paint = (map: ReturnType<typeof painted>) =>
		new MeshPhysicalMaterial({
			map,
			roughness: 0.28,
			clearcoat: 1,
			clearcoatRoughness: 0.08,
		});
	const side = paint(
		painted(128, 128, (pen) => {
			pen.fillStyle = colour;
			pen.fillRect(0, 0, 128, 128);
			pen.fillStyle = "#fff";
			pen.font = `700 46px ${FONT}`;
			pen.textAlign = "center";
			pen.textBaseline = "middle";
			pen.fillText(`#${issue}`, 64, 68, 112);
		}),
	);
	const lid = paint(
		painted(64, 64, (pen) => {
			pen.fillStyle = colour;
			pen.fillRect(0, 0, 64, 64);
			pen.fillStyle = "rgb(255 255 255 / .35)";
			pen.fillRect(24, 0, 16, 64);
		}),
	);
	const mesh = new Mesh(box(CRATE.width, CRATE.height, CRATE.width, 0.07), [
		side,
		side,
		lid,
		lid,
		side,
		side,
	]);

	mesh.castShadow = true;

	return mesh;
}
