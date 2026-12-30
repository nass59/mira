import {
	BufferGeometry,
	CanvasTexture,
	CatmullRomCurve3,
	Color,
	type ColorRepresentation,
	type Curve,
	CurvePath,
	CylinderGeometry,
	Euler,
	ExtrudeGeometry,
	Float32BufferAttribute,
	Group,
	LineCurve3,
	type Material,
	Matrix4,
	Mesh,
	type Object3D,
	QuadraticBezierCurve3,
	Shape,
	SphereGeometry,
	SRGBColorSpace,
	TubeGeometry,
	Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// The shapes all of World is made of. Sizes are in the units of `layout.ts`.

export const at = (x: number, y: number, z: number) => new Vector3(x, y, z);

export const box = (width: number, height: number, depth: number, round = 0.06) =>
	new RoundedBoxGeometry(
		width,
		height,
		depth,
		2,
		Math.min(round, width / 2.01, height / 2.01, depth / 2.01),
	);

export const drum = (top: number, bottom: number, height: number, sides = 36) =>
	new CylinderGeometry(top, bottom, height, sides);

export const ball = (radius: number) => new SphereGeometry(radius, 24, 18);

export const pipe = (points: Vector3[], radius: number) =>
	new TubeGeometry(
		new CatmullRomCurve3(points, false, "centripetal"),
		points.length * 10,
		radius,
		14,
	);

// A gate that a belt goes through.
export function arch(outer: number, inner: number, length: number): BufferGeometry {
	const shape = new Shape();

	shape.moveTo(outer, 0);
	shape.absarc(0, 0, outer, 0, Math.PI, false);
	shape.lineTo(-inner, 0);
	shape.absarc(0, 0, inner, Math.PI, 0, true);
	shape.closePath();

	return new ExtrudeGeometry(shape, {
		depth: length,
		bevelEnabled: true,
		bevelSize: 0.05,
		bevelThickness: 0.05,
		bevelSegments: 3,
		curveSegments: 28,
	})
		.translate(0, 0, -length / 2)
		.rotateY(Math.PI / 2);
}

// A flat band along points, for the belts.
export function band(points: Vector3[], width: number, height: number): BufferGeometry {
	const positions: number[] = [];
	const index: number[] = [];

	for (const [step, point] of points.entries()) {
		const before = points[step - 1] ?? point;
		const next = points[step + 1] ?? point;
		const side = at(before.z - next.z, 0, next.x - before.x)
			.normalize()
			.multiplyScalar(width / 2);

		for (const [way, y] of BAND_CORNERS) {
			positions.push(point.x + side.x * way, point.y - y * height, point.z + side.z * way);
		}

		if (step > 0) {
			index.push(...bandSides((step - 1) * 4));
		}
	}

	const end = (points.length - 1) * 4;

	index.push(0, 2, 1, 0, 3, 2, end, end + 1, end + 2, end, end + 2, end + 3);

	const geometry = new BufferGeometry();

	geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
	geometry.setIndex(index);

	const flat = geometry.toNonIndexed();

	flat.computeVertexNormals();

	return flat;
}

const BAND_CORNERS = [
	[-1, 0],
	[1, 0],
	[1, 1],
	[-1, 1],
] as const;

const bandSides = (first: number) =>
	[0, 1, 2, 3].flatMap((side) => {
		const [a, b] = [first + side, first + ((side + 1) % 4)];

		return [a, b, a + 4, b, b + 4, a + 4];
	});

// Corners made round, cut in short steps.
export function rounded(corners: Vector3[], radius = 0.75): Vector3[] {
	const path = new CurvePath<Vector3>();
	let last = corners[0] ?? at(0, 0, 0);
	const addLine = (to: Vector3) => {
		if (last.distanceTo(to) > 0.001) {
			path.add(new LineCurve3(last, to));
		}
	};

	for (const [index, corner] of corners.entries()) {
		const [before, next] = [corners[index - 1], corners[index + 1]];

		if (before === undefined) {
			continue;
		}

		if (next === undefined) {
			addLine(corner);
			break;
		}

		const cut = Math.min(radius, corner.distanceTo(before) / 2, corner.distanceTo(next) / 2);
		const towards = (point: Vector3) =>
			corner.clone().add(point.clone().sub(corner).setLength(cut));
		const [from, to] = [towards(before), towards(next)];

		addLine(from);
		path.add(new QuadraticBezierCurve3(from, corner, to));
		last = to;
	}

	return path.getSpacedPoints(Math.max(2, Math.ceil(path.getLength() / 0.25)));
}

// Through all points, in even steps.
export const curveOf = (points: Vector3[]): Curve<Vector3> =>
	new CatmullRomCurve3(points, false, "centripetal");

type Draw = (pen: CanvasRenderingContext2D, width: number, height: number) => void;

export function painted(width: number, height: number, draw: Draw): CanvasTexture {
	const canvas = document.createElement("canvas");
	const pen = canvas.getContext("2d");

	canvas.width = width;
	canvas.height = height;

	if (pen === null) {
		throw new Error("This window can't draw a sign");
	}

	draw(pen, width, height);

	const map = new CanvasTexture(canvas);

	map.colorSpace = SRGBColorSpace;
	map.anisotropy = 8;

	return map;
}

export type Turn = { turn?: number; tilt?: number; colour?: ColorRepresentation };
export type Place = [x: number, y: number, z: number];

export type Kit<Name extends string> = {
	put: (name: Name, shape: BufferGeometry, place?: Place, turn?: Turn) => void;
	// The same kit, with another zero.
	from: (place: Place) => Kit<Name>;
	finish: () => Group;
};

export type Finish = { material: Material; colour: ColorRepresentation };

// Joins all shapes of one material into one, with their colours painted on, so each material costs one draw.
export function createKit<Name extends string>(finishes: Record<Name, Finish>): Kit<Name> {
	const parts = new Map<Name, BufferGeometry[]>();

	const kitAt = (origin: Matrix4): Kit<Name> => ({
		put(name, shape, [x, y, z] = [0, 0, 0], { turn = 0, tilt = 0, colour } = {}) {
			const part = shape.index === null ? shape.clone() : shape.toNonIndexed();
			const matrix = new Matrix4().makeRotationFromEuler(new Euler(tilt, turn, 0, "YXZ"));
			const { r, g, b } = new Color(colour ?? finishes[name].colour);
			const count = part.getAttribute("position").count;

			part.deleteAttribute("uv");
			part.applyMatrix4(matrix.setPosition(x, y, z).premultiply(origin));
			part.setAttribute(
				"color",
				new Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3),
			);
			parts.set(name, [...(parts.get(name) ?? []), part]);
			shape.dispose();
		},
		from: (place) => kitAt(origin.clone().multiply(new Matrix4().setPosition(...place))),
		finish() {
			const group = new Group();

			for (const [name, shapes] of parts) {
				const mesh = new Mesh(mergeGeometries(shapes), finishes[name].material);
				const isSolid = !finishes[name].material.transparent;

				mesh.castShadow = isSolid;
				mesh.receiveShadow = isSolid;
				mesh.renderOrder = isSolid ? 0 : 2;
				group.add(mesh);
			}

			return group;
		},
	});

	return kitAt(new Matrix4());
}

// Frees what the graphics card holds. Materials in `shared` live on.
export function disposeOf(object: Object3D, shared: ReadonlySet<Material>): void {
	object.traverse((part) => {
		if (!(part instanceof Mesh)) {
			return;
		}

		part.geometry.dispose();

		for (const material of [part.material].flat()) {
			if (!shared.has(material)) {
				material.map?.dispose();
				material.dispose();
			}
		}
	});
}
