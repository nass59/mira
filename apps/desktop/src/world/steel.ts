import {
	BackSide,
	Color,
	type ColorRepresentation,
	DoubleSide,
	Mesh,
	MeshBasicMaterial,
	MeshPhysicalMaterial,
	PlaneGeometry,
	PMREMGenerator,
	Scene,
	SphereGeometry,
	type Texture,
	type WebGLRenderer,
} from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { createKit, type Finish, type Kit } from "./pieces.ts";

// World is always dark (ADR-0026), so these don't follow Mira's light and dark.
export const COLOURS = {
	back: "#14161b",
	body: "#343842",
	metal: "#a3a8b0",
	shade: "#08090b",
	deck: "#7d828b",
	power: "#ffe9d2",
	room: "#07080a",
	// Blue only means running, and orange only means waiting for you.
	running: "#5aa2ff",
	waiting: "#ff6a26",
	eyes: "#8cc0ff",
	noEyes: "#1a1d24",
};

// Brighter than white, so the glow finds it.
export const hot = (colour: ColorRepresentation, times: number) =>
	new Color(colour).multiplyScalar(times);

export type MaterialName = "body" | "metal" | "deck" | "tint" | "shade" | "glass";
export type Materials = Record<MaterialName, MeshPhysicalMaterial>;
export type SteelKit = Kit<MaterialName | "power">;

export function createMaterials(): Materials {
	const steel = (more: ConstructorParameters<typeof MeshPhysicalMaterial>[0]) =>
		new MeshPhysicalMaterial({ vertexColors: true, ...more });

	return {
		body: steel({ metalness: 0.85, roughness: 0.36, clearcoat: 0.3, clearcoatRoughness: 0.5 }),
		metal: steel({ metalness: 1, roughness: 0.2 }),
		deck: steel({ metalness: 1, roughness: 0.3 }),
		tint: steel({ metalness: 0.35, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.06 }),
		shade: steel({ metalness: 0.3, roughness: 0.25, clearcoat: 1 }),
		glass: glass(),
	};
}

// Clear in the middle, bright at the edge and where a lamp shines.
function glass(): MeshPhysicalMaterial {
	const material = new MeshPhysicalMaterial({
		vertexColors: true,
		metalness: 0,
		roughness: 0.03,
		transparent: true,
		clearcoat: 1,
		envMapIntensity: 1.6,
		depthWrite: false,
	});

	material.onBeforeCompile = (shader) => {
		shader.fragmentShader = shader.fragmentShader.replace(
			"#include <opaque_fragment>",
			`float edge = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.6);
			vec3 shine = totalSpecular;
			#ifdef USE_CLEARCOAT
				shine += (clearcoatSpecularDirect + clearcoatSpecularIndirect) * material.clearcoat;
			#endif
			float bright = max(shine.r, max(shine.g, shine.b));
			diffuseColor.a = clamp(.035 + edge * .5 + bright * .5, 0., .9);
			outgoingLight = min(mix(vec3(.78, .84, 1.), outgoingLight, .45), vec3(1.1));
			#include <opaque_fragment>`,
		);
	};

	return material;
}

// `tint` is the project's colour. `power` is its own per machine, since each one can glow less.
export function steelKit(
	materials: Materials,
	tint: ColorRepresentation,
	power: MeshBasicMaterial,
): SteelKit {
	const finishes: Record<MaterialName | "power", Finish> = {
		body: { material: materials.body, colour: COLOURS.body },
		metal: { material: materials.metal, colour: COLOURS.metal },
		deck: { material: materials.deck, colour: COLOURS.deck },
		tint: { material: materials.tint, colour: tint },
		shade: { material: materials.shade, colour: COLOURS.shade },
		glass: { material: materials.glass, colour: "#ffffff" },
		power: { material: power, colour: hot(COLOURS.power, 1.5) },
	};

	return createKit(finishes);
}

// Colour, brightness, width, height, place.
type Lamp = [string, number, number, number, [number, number, number]];

const LAMPS: Lamp[] = [
	["#ffffff", 9, 14, 7, [0, 20, -4]],
	["#fff1e2", 7, 5, 16, [-19, 7, 4]],
	["#dfeaff", 5, 4, 18, [18, 6, 8]],
	// What a flat deck shows the camera: a soft light far behind it.
	["#f3f6ff", 2.6, 15, 6, [11, 14, -17]],
	["#ffffff", 4, 22, 1.6, [0, 7, 20]],
	["#ffffff", 5, 18, 2, [0, 12, -18]],
];

// A photographer's studio, for the metal and the glass to reflect.
export function studio(renderer: WebGLRenderer): Texture {
	const room = new Scene();
	const wall = new MeshBasicMaterial({ color: COLOURS.room, side: BackSide });
	const meshes = [
		new Mesh(new SphereGeometry(30, 32, 16), wall),
		...LAMPS.map(([colour, times, width, height, place]) => {
			const light = new MeshBasicMaterial({ color: hot(colour, times), side: DoubleSide });
			const lamp = new Mesh(new PlaneGeometry(width, height), light);

			lamp.position.set(...place);
			lamp.lookAt(0, 0, 0);

			return lamp;
		}),
	];
	const maker = new PMREMGenerator(renderer);

	room.add(...meshes);

	const map = maker.fromScene(room, 0.025).texture;

	maker.dispose();

	for (const { geometry, material } of meshes) {
		geometry.dispose();
		material.dispose();
	}

	return map;
}

const FLOOR_SIZE = 600;

// The dark floor, which shows the machines a second time, less clearly.
export function mirror(): Reflector {
	const floor = new Reflector(new PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE), {
		textureWidth: 1024,
		textureHeight: 768,
		clipBias: 0.002,
		shader: {
			name: "Mirror",
			uniforms: {
				color: { value: null },
				tDiffuse: { value: null },
				textureMatrix: { value: null },
				base: { value: new Color(COLOURS.back) },
				much: { value: 0.55 },
			},
			vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv;
				void main() {
					vUv = textureMatrix * vec4(position, 1.);
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
				}`,
			fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 base; uniform float much; varying vec4 vUv;
				void main() {
					vec2 uv = vUv.xy / vUv.w;
					vec3 sum = vec3(0.);
					float all = 0.;
					for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) {
						float w = exp(-float(i * i + j * j) / 7.);
						sum += min(texture2D(tDiffuse, uv + vec2(float(i), float(j)) * .0022).rgb, vec3(3.)) * w;
						all += w;
					}
					gl_FragColor = vec4(mix(base, sum / all, much), 1.);
				}`,
		},
	});

	floor.rotateX(-Math.PI / 2);

	return floor;
}
