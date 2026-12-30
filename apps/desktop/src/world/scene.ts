import {
	Box3,
	Color,
	DirectionalLight,
	HalfFloatType,
	type Material,
	MathUtils,
	Mesh,
	NeutralToneMapping,
	PCFShadowMap,
	PerspectiveCamera,
	PlaneGeometry,
	PointLight,
	Raycaster,
	Scene,
	ShadowMaterial,
	Vector2,
	Vector3,
	WebGLRenderer,
	WebGLRenderTarget,
} from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { type Eye, eyeFor, follow, placeLens, TURN } from "./camera.ts";
import type { Floor, Pace } from "./floor.ts";
import { placeMachines, type Point } from "./layout.ts";
import { buildMachine, createHalo, type MachineParts, type Paint, type Target } from "./machine.ts";
import { at, disposeOf } from "./pieces.ts";
import { COLOURS, createMaterials, mirror, studio } from "./steel.ts";
import { createTraffic, type Traffic } from "./traffic.ts";

// What you look at: all machines, one, or one of its stations.
export type Look = { project: string | null; station: string | null };

export type WorldScene = {
	show: (floor: Floor, pace: Pace, paintOf: (project: string) => Paint) => void;
	look: (next: Look) => void;
	// What is under a point of the window.
	under: (x: number, y: number) => Target | undefined;
	// Turns the camera around by some more, in radians.
	turn: (angle: number) => void;
	dispose: () => void;
};

type Unit = { key: string; parts: MachineParts; traffic: Traffic };

const SUN = 2;
const FILL = 0.8;
const ENVIRONMENT = 1.15;
const LAMP = 3.5;
// Changing their number would build every material again, so there are always as many.
const LAMPS = 8;
// Between two pictures while only robots and drones move, which makes about 30 a second.
const WORK_PAUSE_MS = 20;

// Draws World on `canvas`, and keeps each child of `labels` over the place that its `data-place` names. Throws when
// this Mac can't draw in 3D.
export function createScene(canvas: HTMLCanvasElement, labels: HTMLElement): WorldScene {
	const renderer = new WebGLRenderer({ canvas, antialias: true });
	const scene = new Scene();
	const lens = new PerspectiveCamera(26, 1, 1, 800);
	const materials = createMaterials();
	const shared = new Set<Material>(Object.values(materials));
	const halo = createHalo();
	const environment = studio(renderer);
	const lights = createLights(scene);
	const composer = composerOf(renderer, scene, lens);
	const still = matchMedia("(prefers-reduced-motion: reduce)");
	const eye: Eye = { at: at(0, 0, 0), far: 60, turn: TURN, up: 0.62 };
	let wanted: Eye = eye;
	let units: Unit[] = [];
	let looking: Look = { project: null, station: null };
	let turned = 0;
	let isOn = true;
	let power = 1;
	let isPlaced = false;
	let shown = "";

	scene.background = new Color(COLOURS.back);
	scene.environment = environment;

	function aim(): void {
		const unit = units.find(({ parts }) => parts.project === looking.project);
		const station = unit?.parts.cornersOf.get(looking.station ?? "");
		const all = units.flatMap(({ parts }) => parts.corners);

		if (all.length === 0) {
			return;
		}

		const view = station !== undefined ? "station" : unit !== undefined ? "machine" : "floor";

		wanted = eyeFor(station ?? unit?.parts.corners ?? all, view, TURN + turned, lens);

		// It starts where it should be, and flies from then on.
		if (!isPlaced || still.matches) {
			Object.assign(eye, wanted, { at: wanted.at.clone() });
			isPlaced = true;
		}

		wake();
	}

	function remove({ parts, traffic }: Unit): void {
		traffic.dispose();
		scene.remove(parts.group, traffic.group);
		disposeOf(parts.group, shared);
		disposeOf(traffic.group, shared);

		for (const target of parts.targets) {
			target.geometry.dispose();
		}
	}

	// It is called on every tick of the clock, but draws only when something changed.
	function show(floor: Floor, pace: Pace, paintOf: (project: string) => Paint): void {
		const { machines } = floor;
		const next = JSON.stringify([
			machines,
			floor.isOn,
			pace,
			machines.map(({ project }) => paintOf(project)),
		]);

		if (next === shown) {
			return;
		}

		shown = next;

		const places = placeMachines(floor.machines.map(({ layout }) => layout.area));
		const old = new Map(units.map((unit) => [unit.key, unit]));

		units = floor.machines.map((machine, index) => {
			const place: Point = places[index] ?? { x: 0, z: 0 };
			const paint = paintOf(machine.project);
			const { stations, belts } = machine.layout;
			// A machine is built again only when something about its shape changes.
			const key = JSON.stringify([machine.project, place, paint, stations, belts]);
			const known = old.get(key);

			if (known !== undefined) {
				old.delete(key);

				return known;
			}

			const parts = buildMachine(machine, place, paint, materials, halo);
			const traffic = createTraffic(parts, paint.colour, () => still.matches);

			scene.add(parts.group, traffic.group);

			return { key, parts, traffic };
		});

		const isChanged = old.size > 0 || !isPlaced || units.length !== lights.count;

		for (const unit of old.values()) {
			remove(unit);
		}

		for (const [index, { parts, traffic }] of units.entries()) {
			const machine = floor.machines[index];

			if (machine !== undefined) {
				parts.show(machine);
				traffic.show(machine, floor.isOn, pace);
			}
		}

		isOn = floor.isOn;
		lights.count = units.length;
		lights.shineAt(units.flatMap(({ parts }) => parts.lamps()));

		if (isChanged) {
			lights.cover(units.flatMap(({ parts }) => parts.corners));
			aim();
		}

		wake();
	}

	function resize(): void {
		const { clientWidth: width, clientHeight: height } = canvas;

		if (width === 0 || height === 0) {
			return;
		}

		renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
		renderer.setSize(width, height, false);
		composer.setPixelRatio(renderer.getPixelRatio());
		composer.setSize(width, height);
		lens.aspect = width / height;
		lens.updateProjectionMatrix();
		aim();
		// Its new size emptied the picture, and the next frame would come too late.
		draw(0, false);
	}

	let last = 0;
	let time = 0;
	// The next picture, if one is to come.
	let frame = 0;
	let pause: ReturnType<typeof setTimeout> | undefined;
	let isInView = true;

	// Draws soon, and goes on for as long as something moves. Nothing is drawn while nobody can see it.
	function wake(): void {
		clearTimeout(pause);

		if (frame === 0 && isInView && !document.hidden) {
			frame = requestAnimationFrame(tick);
		}
	}

	function tick(now: number): void {
		// After a pause, things go on from where they were.
		const passed = MathUtils.clamp((now - last) / 1_000, 0, 0.05);

		last = now;
		frame = 0;

		if (!isInView || document.hidden) {
			return;
		}

		const isAlive = isOn && !still.matches && units.some(({ parts }) => parts.isAtWork());

		if (draw(passed, isAlive)) {
			wake();
		} else if (isAlive) {
			pause = setTimeout(wake, WORK_PAUSE_MS);
		}
	}

	// Says whether something is still on its way.
	function draw(seconds: number, isAlive: boolean): boolean {
		if (units.length === 0) {
			return false;
		}

		const isStill = still.matches;
		const passed = isStill ? 0 : seconds;
		const wantedPower = isOn ? 1 : 0;
		let isMoving = false;

		time += passed;
		power += (wantedPower - power) * (isStill ? 1 : 1 - Math.exp(-3 * passed));

		if (Math.abs(wantedPower - power) < 0.005) {
			power = wantedPower;
		} else {
			isMoving = true;
		}

		lights.dim(power);
		scene.environmentIntensity = ENVIRONMENT * (0.12 + power * 0.88);

		for (const { parts, traffic } of units) {
			const isGlowing = parts.tick(time, passed, power, isStill);
			const isBusy = traffic.tick(time, passed, isAlive);

			isMoving ||= isGlowing || isBusy;
		}

		const isFlying = follow(eye, wanted, isStill ? 1 : 1 - Math.exp(-3.4 * passed));

		placeLens(lens, eye);
		composer.render();
		placeLabels(labels, units, lens, canvas);

		return isMoving || isFlying;
	}

	const resizes = new ResizeObserver(resize);
	const views = new IntersectionObserver((entries) => {
		isInView = entries.at(-1)?.isIntersecting ?? true;
		wake();
	});

	resize();
	resizes.observe(canvas);
	views.observe(canvas);
	document.addEventListener("visibilitychange", wake);
	still.addEventListener("change", wake);

	const ray = new Raycaster();

	return {
		show,
		look(next) {
			const isSame = next.project === looking.project && next.station === looking.station;

			looking = next;

			if (!isSame) {
				turned = 0;
				aim();
			}
		},
		turn(angle) {
			turned = MathUtils.clamp(turned + angle, -1.1, 1.1);
			aim();
		},
		under(x, y) {
			const { left, top, width, height } = canvas.getBoundingClientRect();
			const point = new Vector2(((x - left) / width) * 2 - 1, 1 - ((y - top) / height) * 2);
			const targets = units.flatMap(({ parts, traffic }) => [
				...parts.targets,
				...traffic.targets(),
			]);

			ray.setFromCamera(point, lens);

			// Safe: only `Target`s are put on these meshes.
			const hits = ray
				.intersectObjects(targets, false)
				.map(({ object }) => object.userData as Target);

			return bestOf(hits, looking);
		},
		dispose() {
			cancelAnimationFrame(frame);
			clearTimeout(pause);
			resizes.disconnect();
			views.disconnect();
			document.removeEventListener("visibilitychange", wake);
			still.removeEventListener("change", wake);

			for (const unit of units) {
				remove(unit);
			}

			disposeOf(scene, new Set());
			composer.dispose();
			environment.dispose();
			halo.dispose();

			for (const material of shared) {
				material.dispose();
			}

			renderer.dispose();
			// The window can only have a few of them, and frees one by itself much later.
			renderer.forceContextLoss();
		},
	};
}

// From all of them, a click means the machine. On one, what it is about wins: a crate, then its station.
function bestOf(hits: Target[], { project }: Look): Target | undefined {
	const mine = hits.filter((hit) => hit.project === project);

	return (
		mine.find(({ crate }) => crate !== undefined) ??
		mine.find(({ station }) => station !== undefined) ??
		hits[0]
	);
}

function composerOf(
	renderer: WebGLRenderer,
	scene: Scene,
	lens: PerspectiveCamera,
): EffectComposer {
	const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 });
	const composer = new EffectComposer(renderer, target);

	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = PCFShadowMap;
	renderer.toneMapping = NeutralToneMapping;
	composer.addPass(new RenderPass(scene, lens));
	composer.addPass(new UnrealBloomPass(new Vector2(4, 4), 0.34, 0.35, 1));
	composer.addPass(new OutputPass());

	return composer;
}

// The floor, and all light but the one things reflect.
function createLights(scene: Scene) {
	const sun = new DirectionalLight("#ffffff", SUN);
	// From the front, so that the sides are not black.
	const fill = new DirectionalLight("#dfe6ff", FILL);
	const lamps = Array.from({ length: LAMPS }, () => new PointLight(COLOURS.running, 0, 7, 1.6));
	const floor = mirror();
	const shade = new Mesh(
		new PlaneGeometry(600, 600).rotateX(-Math.PI / 2),
		new ShadowMaterial({ opacity: 0.5 }),
	);

	sun.castShadow = true;
	sun.shadow.mapSize.set(4_096, 4_096);
	sun.shadow.radius = 6;
	sun.shadow.normalBias = 0.06;
	fill.position.set(-14, 7, 26);
	shade.position.y = 0.02;
	shade.receiveShadow = true;
	scene.add(sun, sun.target, fill, ...lamps, floor, shade);

	return {
		count: 0,
		// Makes the sun's shadows fall on all of these.
		cover(points: Vector3[]) {
			const all = new Box3().setFromPoints(points);
			const middle = all.getCenter(at(0, 0, 0));
			const reach = all.getSize(at(0, 0, 0)).length() / 2 + 2;

			sun.target.position.copy(middle);
			sun.position.copy(middle).add(at(-16, 34, 20).setLength(reach + 20));
			Object.assign(sun.shadow.camera, {
				left: -reach,
				right: reach,
				top: reach,
				bottom: -reach,
				near: 1,
				far: 2 * reach + 40,
			});
			sun.shadow.camera.updateProjectionMatrix();
		},
		dim(power: number) {
			sun.intensity = SUN * (0.05 + power * 0.95);
			fill.intensity = FILL * (0.08 + power * 0.92);
		},
		shineAt(places: { place: Vector3; colour: string }[]) {
			for (const [index, lamp] of lamps.entries()) {
				const next = places[index];

				lamp.intensity = next === undefined ? 0 : LAMP;

				if (next !== undefined) {
					lamp.position.copy(next.place);
					lamp.color.set(next.colour);
				}
			}
		},
	};
}

export const placeKey = (project: string, place: string) => `${project} ${place}`;

function placeLabels(
	labels: HTMLElement,
	units: Unit[],
	lens: PerspectiveCamera,
	{ clientWidth, clientHeight }: HTMLCanvasElement,
): void {
	const places = new Map(
		units.flatMap(({ parts }) =>
			[...parts.labels].map(([name, place]) => [placeKey(parts.project, name), place] as const),
		),
	);

	for (const label of labels.children) {
		const place =
			label instanceof HTMLElement ? places.get(label.dataset["place"] ?? "") : undefined;

		if (place !== undefined && label instanceof HTMLElement) {
			const { x, y } = place.clone().project(lens);
			const left = (((x + 1) / 2) * clientWidth).toFixed(1);
			const top = (((1 - y) / 2) * clientHeight).toFixed(1);

			label.style.transform = `translate(${left}px, ${top}px) translate(-50%, -100%)`;
			label.style.visibility = "visible";
		}
	}
}
