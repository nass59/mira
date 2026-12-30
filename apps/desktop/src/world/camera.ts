import { Box3, MathUtils, type PerspectiveCamera, type Vector3 } from "three";
import { at } from "./pieces.ts";

// Where the camera is: what it looks at, how far from it, and from which side and height, in radians.
export type Eye = { at: Vector3; far: number; turn: number; up: number };

// A little from the left, so the machines show two sides.
export const TURN = -0.62;
const UP = 0.62;
const UP_CLOSE = 0.55;

// How much air is left around: a station keeps its neighbours in view.
const AIR = { floor: 1.08, machine: 1.14, station: 1.9 };

export type View = keyof typeof AIR;

function axesOf(turn: number, up: number) {
	const toEye = at(Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up));
	const right = at(Math.cos(turn), 0, -Math.sin(turn));

	return { toEye, right, above: toEye.clone().cross(right) };
}

// The nearest place from which every point shows.
// O(n) in points, about 20 for each machine, each time you look elsewhere.
export function eyeFor(points: Vector3[], view: View, turn: number, lens: PerspectiveCamera): Eye {
	const up = view === "station" ? UP_CLOSE : UP;
	const { toEye, right, above } = axesOf(turn, up);
	const tall = Math.tan(MathUtils.degToRad(lens.fov / 2));
	const wide = tall * lens.aspect;
	const middle = new Box3().setFromPoints(points).getCenter(at(0, 0, 0));
	let far = 0;

	// What is nearer looks bigger, so the middle moves a little each time. Six times is plenty.
	for (let round = 0; round < 6; round += 1) {
		const seen = points.map((point) => {
			const from = point.clone().sub(middle);

			return { x: from.dot(right), y: from.dot(above), z: from.dot(toEye) };
		});

		far = Math.max(
			...seen.map(({ x, y, z }) => Math.max(Math.abs(x) / wide, Math.abs(y) / tall) + z),
		);

		const xs = seen.map(({ x, z }) => x / (far - z));
		const ys = seen.map(({ y, z }) => y / (far - z));
		const centre = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;

		middle.addScaledVector(right, centre(xs) * far).addScaledVector(above, centre(ys) * far);
	}

	return { at: middle, far: far * AIR[view], turn, up };
}

// Goes a part of the way, and says whether it is still under way.
export function follow(eye: Eye, wanted: Eye, share: number): boolean {
	eye.at.lerp(wanted.at, share);
	eye.far += (wanted.far - eye.far) * share;
	eye.turn += (wanted.turn - eye.turn) * share;
	eye.up += (wanted.up - eye.up) * share;

	const away =
		eye.at.distanceTo(wanted.at) +
		Math.abs(eye.far - wanted.far) +
		(Math.abs(eye.turn - wanted.turn) + Math.abs(eye.up - wanted.up)) * eye.far;

	if (away > 0.02) {
		return true;
	}

	Object.assign(eye, wanted, { at: wanted.at.clone() });

	return false;
}

export function placeLens(lens: PerspectiveCamera, { at: middle, far, turn, up }: Eye): void {
	lens.position.copy(middle).addScaledVector(axesOf(turn, up).toEye, far);
	lens.lookAt(middle);
}
