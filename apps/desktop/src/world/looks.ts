import {
	CapsuleGeometry,
	Color,
	type ColorRepresentation,
	Group,
	Mesh,
	MeshBasicMaterial,
	SphereGeometry,
	TorusGeometry,
} from "three";
import { arch, at, ball, box, drum, pipe } from "./pieces.ts";
import { COLOURS, type Materials, type SteelKit, steelKit } from "./steel.ts";

// How a part moves: the seconds World has run, whether the stage works, and the seconds since the last picture.
export type Move = (time: number, isOn: boolean, passed: number) => void;

type Bench = {
	// For what stands still.
	kit: SteelKit;
	// Makes a part that moves by itself.
	live: (draw: (put: SteelKit["put"]) => void) => Group;
	// A part that shines blue while the stage works.
	lit: (shape: Mesh["geometry"]) => Mesh;
};

const wave = (time: number, speed: number) => Math.sin(time * speed);

// The machine of each stage the factory names itself. The belt is at z 0, and it stands behind and works over it.
const LOOKS: Record<string, (bench: Bench) => Move> = {
	triage({ kit: { put }, live }) {
		put("body", box(2, 1, 1.4, 0.26), [0, 0.5, -1.75]);
		put("metal", drum(0.7, 0.7, 0.1), [0, 1.03, -1.75]);
		put("tint", drum(0.64, 0.64, 0.2), [0, 1.14, -1.75]);
		put("glass", drum(0.56, 0.56, 1.1), [0, 1.75, -1.75]);
		put("tint", drum(0.68, 0.68, 0.26), [0, 2.4, -1.75]);

		for (let index = 0; index < 9; index += 1) {
			const angle = index * 2.4;
			const height = 1.36 + Math.floor(index / 3) * 0.26;

			put(index % 3 === 0 ? "tint" : "metal", ball(0.17), [
				Math.cos(angle) * 0.3,
				height,
				-1.75 + Math.sin(angle) * 0.3,
			]);
		}

		const spout = [
			at(0.5, 1.9, -1.75),
			at(1, 1.95, -1.7),
			at(1.1, 1.7, -1.1),
			at(1.05, 1.5, -0.55),
		];

		put("metal", pipe(spout, 0.11));
		put("shade", box(0.9, 0.42, 0.06), [-0.35, 0.55, -1.04]);
		put("power", box(0.5, 0.06, 0.03, 0.01), [-0.4, 0.6, -1]);

		const fan = live((add) => {
			for (let index = 0; index < 4; index += 1) {
				add("metal", box(0.86, 0.05, 0.2, 0.02), [0, 0, 0], { turn: (index * Math.PI) / 4 });
			}

			add("shade", drum(0.14, 0.14, 0.16), [0, 0.03, 0]);
		});

		fan.position.set(0, 2.6, -1.75);

		return (_time, isOn, passed) => {
			fan.rotation.y += isOn ? passed * 9 : 0;
		};
	},

	architect({ kit: { put }, live }) {
		const tilt = -0.22;

		put("body", box(2.5, 0.85, 1.4, 0.2), [0, 0.42, -1.75]);
		put("metal", box(2.5, 1.62, 0.1, 0.05), [0, 1.72, -1.98], { tilt });
		put("shade", box(2.34, 1.46, 0.1, 0.05), [0, 1.73, -1.95], { tilt });

		for (let index = 0; index < 4; index += 1) {
			const line = box(1.9 - index * 0.35, 0.045, 0.03, 0.01);

			put("power", line, [-0.1 - index * 0.17, 1.35 + index * 0.25, -1.8 - index * 0.054], {
				tilt,
			});
		}

		const pen = live((add) => {
			add("metal", box(0.1, 1.7, 0.1, 0.03), [0, 0, 0], { tilt });
			add("tint", box(0.34, 0.34, 0.24, 0.08), [0, 0.1, 0.06], { tilt });
		});

		pen.position.set(0.95, 1.76, -1.8);

		return (time, isOn) => {
			pen.position.x = isOn ? wave(time, 1.7) * 0.95 : 0.95;
		};
	},

	implement({ kit: { put }, live, lit }) {
		put("body", box(1.3, 3, 1.15, 0.2), [0, 1.5, -2.05]);
		put("metal", box(1.42, 0.16, 1.27, 0.06), [0, 2.2, -2.05]);
		put("shade", box(0.56, 0.9, 0.06, 0.03), [0, 1.35, -1.47]);
		put("power", box(0.07, 0.7, 0.04, 0.02), [-0.12, 1.35, -1.44]);
		put("power", box(0.07, 0.7, 0.04, 0.02), [0.12, 1.35, -1.44]);
		put("metal", box(0.5, 0.42, 1.9, 0.1), [0, 2.72, -1]);
		put("metal", drum(0.12, 0.12, 0.3), [0.35, 3.1, -2.3]);
		put("metal", drum(0.09, 0.09, 0.4), [-0.3, 3.15, -2.3]);

		const head = live((add) => {
			add("tint", box(0.82, 0.8, 0.82, 0.2));
			add("metal", drum(0.2, 0.05, 0.36), [0, -0.56, 0]);
			add("metal", drum(0.3, 0.3, 0.1), [0, -0.42, 0]);
		});
		const beam = lit(drum(0.035, 0.035, 1));

		return (time, isOn) => {
			head.position.set(
				isOn ? wave(time, 1.3) * 0.28 : 0,
				2.5 + (isOn ? wave(time, 6) * 0.16 : 0),
				0,
			);
			beam.visible = isOn;
			beam.scale.y = head.position.y - 1.78;
			beam.position.set(head.position.x, 1.02 + beam.scale.y / 2, 0);
		};
	},

	review({ kit: { put }, live }) {
		put("body", drum(0.62, 0.85, 0.55), [0.7, 0.27, -1.9]);
		put("metal", drum(0.11, 0.11, 2.1), [0.7, 1.4, -1.9]);
		put("tint", ball(0.22), [0.7, 2.45, -1.9]);
		put("body", box(1.2, 0.95, 0.8, 0.18), [-0.55, 0.47, -2.1]);
		put("shade", box(0.9, 0.5, 0.05, 0.03), [-0.55, 0.56, -1.7]);
		put("power", box(0.5, 0.06, 0.03, 0.01), [-0.62, 0.66, -1.67]);
		put("power", box(0.32, 0.06, 0.03, 0.01), [-0.71, 0.48, -1.67]);

		const lens = live((add) => {
			add("tint", new TorusGeometry(0.72, 0.12, 18, 44));
			add("metal", new TorusGeometry(0.6, 0.05, 12, 44));
			add("glass", drum(0.62, 0.62, 0.06).rotateX(Math.PI / 2));
			add("metal", drum(0.08, 0.08, 0.9), [0.62, 0.62, -0.1]);
		});

		lens.rotation.x = -0.55;

		return (time, isOn) => {
			lens.position.set(
				isOn ? wave(time, 1.5) * 0.6 : 0.3,
				1.85 + (isOn ? wave(time, 3) * 0.08 : 0),
				-0.35,
			);
		};
	},

	pr({ kit: { put }, live }) {
		put("body", arch(1.3, 0.98, 1), [0.95, 0.1, 0]);
		put("metal", arch(1.36, 1.3, 0.12), [0.95, 0.1, 0]);
		put("body", box(1.9, 1.5, 1, 0.24), [-0.2, 0.75, -2.05]);
		put("shade", box(1.2, 0.6, 0.05, 0.03), [-0.25, 0.9, -1.54]);
		put("power", box(0.7, 0.07, 0.03, 0.01), [-0.35, 1.02, -1.51]);
		put("power", box(0.42, 0.07, 0.03, 0.01), [-0.49, 0.82, -1.51]);

		for (const x of [-0.7, -0.4]) {
			const bend = [
				at(x, 1.4, -2.2),
				at(x, 2.1, -2.2),
				at(x + 0.15, 2.35, -2.1),
				at(x + 0.8, 2.35, -2),
				at(x + 1.35, 2.1, -1.3),
				at(x + 1.55, 1.35, -0.6),
			];

			put("metal", pipe(bend, 0.1));
		}

		const stamp = live((add) => {
			add("tint", drum(0.34, 0.34, 0.3));
			add("metal", drum(0.08, 0.08, 0.9), [0, 0.5, 0]);
		});

		return (time, isOn) => {
			stamp.position.set(-0.15, 1.95 + (isOn ? Math.abs(wave(time, 3)) * 0.45 : 0.4), 0);
		};
	},
};

// For a stage Mira doesn't know: a plain console, whose light goes round while it works.
function plainConsole({ kit: { put }, lit }: Bench): Move {
	put("body", box(2.2, 1.2, 1.2, 0.24), [0, 0.6, -1.8]);
	put("metal", box(2.3, 0.1, 1.3, 0.05), [0, 1.2, -1.8]);
	put("shade", box(1.5, 0.6, 0.05, 0.03), [0, 0.75, -1.2]);
	put("power", box(0.9, 0.06, 0.03, 0.01), [-0.15, 0.8, -1.17]);
	put("tint", drum(0.3, 0.36, 0.3), [0, 1.36, -1.8]);

	const light = lit(box(0.42, 0.12, 0.42, 0.05));

	light.position.set(0, 1.58, -1.8);

	return (_time, isOn, passed) => {
		light.rotation.y += isOn ? passed * 3 : 0;
	};
}

export type StationLook = { group: Group; move: Move };

// What stands still goes into `kit`, which draws it with the rest of the project's machine.
export function lookOf(
	stage: string,
	kit: SteelKit,
	tint: ColorRepresentation,
	materials: Materials,
	light: MeshBasicMaterial,
	power: MeshBasicMaterial,
): StationLook {
	const group = new Group();
	const draw = Object.hasOwn(LOOKS, stage) ? LOOKS[stage] : undefined;
	const move = (draw ?? plainConsole)({
		kit,
		live(add) {
			const part = steelKit(materials, tint, power);

			add(part.put);

			const made = part.finish();

			group.add(made);

			return made;
		},
		lit(shape) {
			const mesh = new Mesh(shape, light);

			group.add(mesh);

			return mesh;
		},
	});

	return { group, move };
}

export type Robot = { group: Group; eyes: MeshBasicMaterial };

export function createRobot(
	tint: ColorRepresentation,
	materials: Materials,
	power: MeshBasicMaterial,
): Robot {
	const kit = steelKit(materials, tint, power);
	const limb = (radius: number, length: number) => new CapsuleGeometry(radius, length, 6, 16);
	const eyes = new MeshBasicMaterial({ color: new Color(COLOURS.noEyes) });
	const visor = new Mesh(new SphereGeometry(0.215, 24, 18).scale(1, 0.72, 1), eyes);

	for (const side of [-1, 1]) {
		kit.put("metal", limb(0.11, 0.2), [side * 0.13, 0.2, 0]);
		kit.put("metal", limb(0.08, 0.26), [side * 0.34, 0.72, 0.1], { tilt: -0.7 });
	}

	kit.put("metal", limb(0.25, 0.26), [0, 0.66, 0]);
	kit.put("metal", ball(0.31), [0, 1.2, 0]);
	kit.put("metal", drum(0.015, 0.015, 0.26, 8), [0.14, 1.55, -0.05]);
	kit.put("tint", box(0.36, 0.42, 0.18, 0.07), [0, 0.72, -0.27]);
	kit.put("tint", ball(0.05), [0.14, 1.7, -0.05]);
	kit.put("shade", new SphereGeometry(0.235, 24, 18).scale(1.05, 0.82, 1), [0, 1.21, 0.1]);

	const group = kit.finish();

	visor.position.set(0, 1.21, 0.13);
	group.add(visor);

	return { group, eyes };
}

export type DroneBody = { group: Group; spin: (passed: number) => void };

export function createDrone(
	tint: ColorRepresentation,
	materials: Materials,
	power: MeshBasicMaterial,
): DroneBody {
	const kit = steelKit(materials, tint, power);
	const arms = [-1, 1].flatMap((x) => [-1, 1].map((z) => ({ x, z })));
	const flat = { tilt: Math.PI / 2 };

	kit.put("metal", ball(0.36).scale(1, 0.55, 1));
	kit.put("tint", new TorusGeometry(0.34, 0.05, 10, 36), [0, 0, 0], flat);
	// The lines a crate hangs from.
	kit.put("metal", drum(0.012, 0.012, 0.9, 6), [-0.3, -0.45, 0]);
	kit.put("metal", drum(0.012, 0.012, 0.9, 6), [0.3, -0.45, 0]);

	for (const { x, z } of arms) {
		const turn = -Math.atan2(z, x);

		kit.put("metal", box(1.15, 0.08, 0.12, 0.03), [x * 0.42, 0.02, z * 0.42], { turn });
		kit.put("metal", new TorusGeometry(0.42, 0.025, 8, 36), [x * 0.82, 0.12, z * 0.82], flat);
		kit.put("tint", drum(0.07, 0.09, 0.18, 14), [x * 0.82, 0.1, z * 0.82]);
	}

	const group = kit.finish();
	const blades = arms.map(({ x, z }) => {
		const blade = steelKit(materials, tint, power);

		blade.put("shade", box(0.76, 0.015, 0.07, 0.005));

		const made = blade.finish();

		made.position.set(x * 0.82, 0.2, z * 0.82);
		group.add(made);

		return made;
	});

	return {
		group,
		spin(passed) {
			for (const blade of blades) {
				blade.rotation.y += passed * 28;
			}
		},
	};
}
