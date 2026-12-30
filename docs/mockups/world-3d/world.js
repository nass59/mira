// PROTOTYPE, throwaway. One set of made-up tasks, six worlds. No tests, no real logs, no replay, no keyboard.
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { buildGloss, GLOSS } from "./gloss.js";
import { layOut, PROJECTS } from "./data.js";
import { avenue, buildLand, buildShell, TOWN, TOWN_LOOK, vanOf } from "./town.js";

const $ = (q) => document.querySelector(q);
const V = (x, y, z) => new T.Vector3(x, y, z);
const query = new URLSearchParams(location.search);
const state = {
	world: query.get("world") ?? "steel",
	dark: query.has("theme") ? query.get("theme") === "dark" : matchMedia("(prefers-color-scheme: dark)").matches,
	project: query.get("project"), room: query.get("room"), turn: 0,
};
const title = (stage) => (stage === "qa" ? "QA" : stage[0].toUpperCase() + stage.slice(1));
const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;

const LOOK = {
	light: { ground: "#e4e2de", path: "#dcd8d0", floor: "#f7f5f1", floorOff: "#d9d6d0", wall: "#ffffff", wallOff: "#cfccc6", trim: "#c9c5bd", mid: "#a9a59d", dark: "#4a4850", belt: "#6b6972", tree: "#c3cbb9", work: "#1d5fd1", wash: "#bcd4fb", you: "#ff7a3d", youWash: "#ffd9c4", ok: "#4fcf8b", hemi: 1.7, sun: 1.75, shade: .16, glass: .2 },
	dark: { ground: "#2b2b30", path: "#3a3a41", floor: "#4a4a52", floorOff: "#2a2a2f", wall: "#6a6a74", wallOff: "#36363c", trim: "#55555e", mid: "#74747e", dark: "#17171b", belt: "#1f1f24", tree: "#3c4540", work: "#7db7ff", wash: "#2f5c9c", you: "#ff7a3d", youWash: "#7a3d20", ok: "#62d99b", hemi: 1.5, sun: 1.5, shade: .4, glass: .13 },
};

// --- Pieces. Everything that stands still is painted into one shape, so it costs one draw. ---
function makeKit() {
	const parts = [];
	const from = (origin) => ({
		add(geometry, colour, x = 0, y = 0, z = 0, turn = 0, tilt = 0) {
			const part = geometry.index ? geometry.toNonIndexed() : geometry.clone();
			part.deleteAttribute("uv");
			const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(tilt, turn, 0, "YXZ")).setPosition(x, y, z);
			part.applyMatrix4(m.premultiply(origin));
			const paint = new T.Color(colour).toArray(), n = part.getAttribute("position").count;
			part.setAttribute("color", new T.Float32BufferAttribute(Array.from({ length: n }, () => paint).flat(), 3));
			parts.push(part);
		},
		at: (x, y, z, turn = 0, size = 1) =>
			from(origin.clone().multiply(new T.Matrix4().makeRotationY(turn).scale(V(size, size, size)).setPosition(x, y, z))),
	});
	return { ...from(new T.Matrix4()), finish: () => mergeGeometries(parts) };
}
const box = (w, h, d, r = .06) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const drum = (top, bottom, h, n = 40) => new T.CylinderGeometry(top, bottom, h, n);

/** A flat-topped band along points: belts, paths. */
function band(points, width, height) {
	const pos = [], index = [];
	points.forEach((p, i) => {
		const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
		const side = V(-(b.z - a.z), 0, b.x - a.x).normalize().multiplyScalar(width / 2);
		for (const [s, y] of [[-1, 0], [1, 0], [1, -height], [-1, -height]]) pos.push(p.x + side.x * s, p.y + y, p.z + side.z * s);
		if (i) for (let k = 0; k < 4; k++) {
			const o = (i - 1) * 4, n = (k + 1) % 4;
			index.push(o + k, o + n, o + 4 + k, o + n, o + 4 + n, o + 4 + k);
		}
	});
	const e = (points.length - 1) * 4;
	index.push(0, 2, 1, 0, 3, 2, e, e + 1, e + 2, e, e + 2, e + 3);
	const g = new T.BufferGeometry();
	g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
	g.setIndex(index);
	const flat = g.toNonIndexed();
	flat.computeVertexNormals();
	return flat;
}

/** Corners made round, then cut in short steps so the station can bend them. */
function rounded(corners, r = .75) {
	const path = new T.CurvePath();
	let last = corners[0];
	for (let i = 1; i < corners.length; i++) {
		const c = corners[i], next = corners[i + 1];
		if (!next) { path.add(new T.LineCurve3(last, c)); break; }
		const cut = Math.min(r, c.distanceTo(corners[i - 1]) / 2, c.distanceTo(next) / 2);
		const a = c.clone().add(corners[i - 1].clone().sub(c).setLength(cut)), b = c.clone().add(next.clone().sub(c).setLength(cut));
		if (last.distanceTo(a) > .001) path.add(new T.LineCurve3(last, a));
		path.add(new T.QuadraticBezierCurve3(a, c, b));
		last = b;
	}
	return path.getSpacedPoints(Math.max(2, Math.ceil(path.getLength() / .25)));
}

function painted(width, height, draw) {
	const c = document.createElement("canvas");
	c.width = width; c.height = height;
	draw(c.getContext("2d"), width, height);
	const map = new T.CanvasTexture(c);
	map.colorSpace = T.SRGBColorSpace;
	map.anisotropy = 8;
	return map;
}
const FONT = "system-ui, sans-serif";

function signOf(text, colour, look, isQuiet) {
	const map = painted(512, 112, (g, w, h) => {
		g.fillStyle = state.dark ? "#1a1a1d" : "#ffffff";
		g.beginPath(); g.roundRect(0, 0, w, h, 22); g.fill();
		g.globalAlpha = isQuiet ? .45 : 1;
		g.fillStyle = colour;
		g.beginPath(); g.roundRect(18, 22, 16, h - 44, 8); g.fill();
		g.fillStyle = state.dark ? "#f5f5f6" : "#17161a";
		g.font = `650 60px ${FONT}`; g.textBaseline = "middle";
		g.fillText(title(text), 54, h / 2 + 4, w - 74);
	});
	return new T.Mesh(new T.PlaneGeometry(2.9, .635), new T.MeshBasicMaterial({ map, transparent: true }));
}

function crateOf(number, colour) {
	const face = painted(128, 128, (g) => {
		g.fillStyle = colour; g.fillRect(0, 0, 128, 128);
		g.fillStyle = "#fff"; g.font = `700 46px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle";
		g.fillText(`#${number}`, 64, 68, 112);
	});
	const lid = painted(64, 64, (g) => {
		g.fillStyle = colour; g.fillRect(0, 0, 64, 64);
		g.fillStyle = "rgb(255 255 255 / .35)"; g.fillRect(24, 0, 16, 64);
	});
	const side = new T.MeshLambertMaterial({ map: face }), top = new T.MeshLambertMaterial({ map: lid });
	const mesh = new T.Mesh(box(.95, .85, .95, .07), [side, side, top, top, side, side]);
	mesh.castShadow = true;
	return mesh;
}

/** What tells one room from another. A stage nobody drew gets the plain bench. */
const FURNITURE = {
	triage(k, c) { k.add(box(1.5, .08, .5), c.trim, 0, .5, 0); k.add(box(1.5, .08, .5), c.trim, 0, 1, 0); [-.55, -.3, -.05, .3].forEach((x, i) => k.add(box(.2, .36, .34, .03), i % 2 ? c.mid : c.wall, x, .72, 0)); k.add(box(.08, 1.1, .5), c.trim, -.74, .55, 0); k.add(box(.08, 1.1, .5), c.trim, .74, .55, 0); },
	architect(k, c) { k.add(box(1.5, .07, .95), c.wall, 0, .95, 0, 0, .5); k.add(box(.1, .9, .1), c.mid, -.55, .45, 0); k.add(box(.1, .9, .1), c.mid, .55, .45, 0); k.add(box(.9, .02, .5, .01), c.mid, 0, 1.0, .02, 0, .5); },
	implement(k, c) { k.add(box(1.7, .08, .7), c.trim, 0, .7, 0); k.add(box(.08, .7, .6), c.trim, -.75, .35, 0); k.add(box(.08, .7, .6), c.trim, .75, .35, 0); for (const x of [-.4, .4]) { k.add(box(.72, .48, .06), c.dark, x, 1.08, -.1); k.add(box(.1, .2, .1), c.mid, x, .8, -.1); } },
	qa(k, c) { k.add(box(1.5, .7, .6), c.trim, 0, .35, 0); for (const x of [-.45, 0, .45]) { k.add(drum(.16, .16, .5, 20), c.wall, x, .95, 0); k.add(drum(.17, .17, .1, 20), c.dark, x, 1.22, 0); } },
	docs(k, c) { k.add(box(1.5, 1.35, .4), c.trim, 0, .67, 0); for (const y of [.35, .95]) for (let i = 0; i < 6; i++) k.add(box(.15, .42, .1, .02), i % 3 ? c.wall : c.mid, -.52 + i * .21, y, .2); },
	review(k, c) { k.add(box(.7, 1.2, .5), c.trim, 0, .6, 0); k.add(new T.TorusGeometry(.3, .06, 10, 28), c.dark, 0, 1.55, 0); k.add(box(.09, .4, .09), c.dark, 0, 1.2, 0); },
	"pull request"(k, c) { k.add(box(1.5, .1, .7), c.trim, 0, .15, 0); k.add(box(.6, .5, .55), c.wall, -.35, .46, 0); k.add(box(.55, .42, .5), c.mid, .38, .42, 0); k.add(box(.5, .4, .5), c.wall, -.25, .92, 0); },
	other(k, c) { k.add(box(1.5, .1, .6), c.trim, 0, .6, 0); k.add(box(.1, .6, .5), c.trim, -.6, .3, 0); k.add(box(.1, .6, .5), c.trim, .6, .3, 0); },
};

function robotOf(c, isQuiet, paint) {
	const k = makeKit(), shell = isQuiet ? c.wallOff : c.wall;
	k.add(new T.CapsuleGeometry(.27, .34, 6, 20), shell, 0, .55, 0);
	k.add(drum(.24, .3, .16, 24), c.mid, 0, .12, 0);
	k.add(box(.52, .42, .42, .13), shell, 0, 1.22, 0);
	k.add(box(.42, .22, .06, .05), c.dark, 0, 1.22, .2);
	k.add(new T.CapsuleGeometry(.07, .34, 4, 12), c.mid, -.36, .66, .16, 0, -.9);
	k.add(new T.CapsuleGeometry(.07, .34, 4, 12), c.mid, .36, .66, .16, 0, -.9);
	const robot = new T.Mesh(k.finish(), paint);
	robot.castShadow = true;
	const eyes = new T.Mesh(mergeGeometries([-.1, .1].map((x) => new T.SphereGeometry(.05, 10, 8).translate(x, 1.22, .235))), new T.MeshBasicMaterial({ color: c.mid }));
	robot.add(eyes);
	return { robot, eyes };
}

// --- The two worlds: only where things stand and what they are made of. ---
const BELT = .5;
const SITE = {
	W: 3.4, gap: 1.7, lead: 5.2, rowOf: (n) => n.row * 5.4, isBent: false,
	frames() {
		let z = 0;
		return PROJECTS.map((p, i) => {
			const rows = Math.max(...layOut(p).nodes.map((n) => n.rows)), mine = z;
			z += rows * 5.4 + (layOut(p).back.length ? 1.9 : 0) + 1;
			return { place: (x, y, zz) => V(x - 21, y, zz + mine - 13), heading: () => 0, i };
		});
	},
};
const STATION = {
	W: 3.3, gap: 1.3, lead: 4.6, rowOf: (n) => (n.row - (n.rows - 1) / 2) * 5, isBent: true,
	frames() {
		// Each arm leaves the hub and bends, so a long one stays near.
		const arms = [[-.2, -1 / 42], [2.25, 1 / 34], [.8, -1 / 34], [3.95, -1 / 34]], hub = 4.6;
		return PROJECTS.map((_, i) => {
			const [t0, bend] = arms[i], heading = (x) => t0 + bend * x;
			return {
				heading, i,
				place(x, y, z) {
					const t = heading(x);
					return V(hub * Math.cos(t0) + (Math.sin(t) - Math.sin(t0)) / bend - Math.sin(t) * z, y, hub * Math.sin(t0) - (Math.cos(t) - Math.cos(t0)) / bend + Math.cos(t) * z);
				},
			};
		});
	},
};

let scene, places, movers, billboards, labels, allPoints, hits, vehicleIn;
const renderer = new T.WebGLRenderer({ canvas: $("canvas"), antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.info.autoReset = false;
let composer;
const camera = new T.PerspectiveCamera(26, 1, 1, 400);

function label(at, className, project, when, onClick) {
	const el = document.createElement(onClick ? "button" : "div");
	el.className = `label ${className}`;
	if (onClick) el.onclick = onClick;
	$("#labels").append(el);
	const one = { el, at, project, when, isEmpty: false };
	labels.push(one);
	return one;
}

function build() {
	scene?.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material ?? []].flat()) { m.map?.dispose(); m.dispose(); } });
	$("#labels").replaceChildren();
	scene = new T.Scene();
	composer?.dispose(); composer = null;
	places = []; movers = []; billboards = []; labels = []; allPoints = []; hits = [];
	const mode = state.dark ? "dark" : "light", isTown = state.world === "town", isSite = state.world !== "station", world = isTown ? TOWN : isSite ? SITE : STATION;
	const c = { ...LOOK[mode], ...(isTown && TOWN_LOOK[mode]) };
	document.documentElement.style.colorScheme = state.dark ? "dark" : "light";
	$("#view").dataset.world = state.world;
	const isGloss = GLOSS.includes(state.world);
	renderer.toneMapping = isGloss ? T.NeutralToneMapping : T.NoToneMapping;
	if (isGloss) {
		places = buildGloss({ style: state.world, dark: state.dark, scene, renderer, PROJECTS, layOut, makeKit, box, band, rounded, painted, label, look, FONT, title, hits, allPoints });
		composer = new EffectComposer(renderer, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }));
		composer.addPass(new RenderPass(scene, camera));
		composer.addPass(new UnrealBloomPass(new T.Vector2(4, 4), scene.userData.bloom, .35, state.dark ? 1 : 1.35));
		composer.addPass(new OutputPass());
		resize(); refresh(); jump();
		return;
	}
	const paint = new T.MeshLambertMaterial({ vertexColors: true });
	const glass = new T.MeshPhongMaterial({ color: "#ffffff", transparent: true, opacity: c.glass, shininess: 90, depthWrite: false });
	const kit = makeKit(), glassKit = makeKit();

	scene.add(new T.HemisphereLight("#ffffff", state.dark ? "#6b7088" : "#d8d2c8", c.hemi));
	const sun = new T.DirectionalLight(state.dark ? "#c9d6ff" : "#fffaf2", c.sun);
	sun.position.set(-22, isTown ? 32 : 40, 18);
	sun.castShadow = true;
	sun.shadow.mapSize.set(4096, 4096);
	Object.assign(sun.shadow.camera, isTown ? { left: -56, right: 56, top: 46, bottom: -46, near: -40, far: 140 } : { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 120 });
	sun.shadow.radius = 5; sun.shadow.normalBias = isTown ? .14 : .05;
	scene.add(sun);

	const frames = world.frames();
	PROJECTS.forEach((project, i) => places.push(buildPlace(project, frames[i])));
	isTown ? buildTown() : isSite ? buildSite() : buildStation();

	const still = new T.Mesh(kit.finish(), paint);
	still.castShadow = still.receiveShadow = true;
	scene.add(still);
	if (!isSite) scene.add(new T.Mesh(glassKit.finish(), glass));
	resize();
	refresh();
	jump();

	function buildPlace(project, frame) {
		const { W, gap, lead } = world, { nodes, back, cols } = layOut(project), off = !!project.quiet;
		const colour = project.colour[state.dark ? 1 : 0];
		const at = (x, y, z) => frame.place(x, y, z), bent = (points) => points.map((p) => at(p.x, p.y, p.z));
		const place = { project, colour, rooms: {}, points: [], routes: {}, crates: [], frame };
		const see = (...v) => { place.points.push(...v); allPoints.push(...v); };
		const spot = {};
		for (const n of nodes) spot[n.name] = { x: lead + W / 2 + n.col * (W + gap), z: world.rowOf(n) };
		const endX = lead + cols * (W + gap) + 1.9;

		const belt = (points, isBack) => {
			const way = bent(points);
			kit.add(band(way, .95, .16), off ? c.mid : isBack ? c.mid : c.belt);
			if (isSite || isBack) kit.add(band(way.map((p) => p.clone().setY(p.y - .1)), 1.1, .1), c.trim);
			// Arrows say which way, legs hold it up.
			for (let k = 3; k < way.length - 1; k += 5) {
				const a = way[k], b = way[k + 1], turn = Math.atan2(-(b.z - a.z), b.x - a.x), arrow = kit.at(a.x, a.y + .015, a.z, turn);
				arrow.add(box(.3, .03, .07, .01), c.trim, 0, 0, .09, .75); arrow.add(box(.3, .03, .07, .01), c.trim, 0, 0, -.09, -.75);
				if (isSite && k % 10 === 3) kit.add(box(.12, BELT, .8), c.mid, a.x, BELT / 2 - .1, a.z, turn);
			}
			// The station's belts run in glass.
			if (!isSite) {
				const curve = new T.CatmullRomCurve3(way.map((p) => p.clone().setY(p.y + .4)));
				glassKit.add(new T.TubeGeometry(curve, way.length, .85, 14), "#ffffff");
				for (let k = 0; k < way.length; k += 6) {
					const p = curve.getPoint(k / way.length), t = curve.getTangent(k / way.length);
					kit.add(new T.TorusGeometry(.87, .05, 6, 28), off ? c.wallOff : c.wall, p.x, p.y, p.z, Math.atan2(t.x, t.z), -Math.asin(t.y));
				}
			}
		};
		const flat = (...xz) => rounded(xz.map(([x, z]) => V(x, BELT, z)));
		const through = (n) => [spot[n].x, spot[n].z];
		const wayTo = (key, points) => { place.routes[key] = bent(points); };

		// In, to the first room.
		const first = spot[project.start];
		belt(flat([0, 0], [first.x - W / 2, first.z]));
		place.queue = [0, 1, 2].map((k) => at(lead - .8 - k * 1.2, BELT, 0));
		wayTo("queue>" + project.start, flat([lead - .8, 0], through(project.start)));

		for (const n of nodes) {
			const a = spot[n.name];
			if (isSite) belt(flat([a.x - W / 2, a.z], [a.x + W / 2, a.z]));
			for (const next of project.stages[n.name]) {
				if (next === "end") {
					belt(flat([a.x + W / 2, a.z], [endX - 1.7, 0]));
					continue;
				}
				const b = spot[next], isBack = back.some(([p, q]) => p === n.name && q === next);
				let way;
				if (!isBack) {
					// ponytail: a jump over a column in its own row would cross a room; none of these four does it.
					const turnAt = b.x - W / 2 - gap / 2;
					way = a.z === b.z ? flat([a.x + W / 2, a.z], [b.x - W / 2, b.z]) : flat([a.x + W / 2, a.z], [turnAt, a.z], [turnAt, b.z], [b.x - W / 2, b.z]);
				} else if (isSite) {
					// Work sent back runs in front of the rooms.
					const x0 = a.x + W / 2 + gap / 2, x1 = b.x - W / 2 - gap / 2, z = a.z + 2.3;
					way = flat([x0, a.z + .5], [x0, z], [x1, z], [x1, b.z + .5]);
				} else {
					// Work sent back flies over the rooms.
					way = Array.from({ length: 30 }, (_, k) => V(T.MathUtils.lerp(a.x, b.x, k / 29), 1.9 + Math.sin((k / 29) * Math.PI) * 2.3, a.z));
				}
				belt(way, isBack);
				wayTo(`${n.name}>${next}`, [V(a.x, BELT, a.z), ...way, V(b.x, BELT, b.z)]);
			}
			place.rooms[n.name] = room(n, a);
		}

		function room(n, a) {
			const p = at(a.x, 0, a.z), wall = off ? c.wallOff : c.wall, floor = off ? c.floorOff : c.floor;
			let glow, robotAt, face;
			if (isSite) {
				kit.add(box(W, .16, 4), floor, p.x, .08, p.z - .95);
				kit.add(box(W, 1.9, .16), wall, p.x, .95, p.z - 2.9);
				for (const s of [-1, 1]) kit.add(box(.14, 1.35, 2), wall, p.x + s * (W / 2 - .07), .67, p.z - 1.95);
				(FURNITURE[n.name] ?? FURNITURE.other)(kit.at(p.x + .55, .16, p.z - 2.3, 0, .95), c);
				glow = new T.Mesh(new T.PlaneGeometry(W - .3, 3.7).rotateX(-Math.PI / 2).translate(p.x, .175, p.z - .95), new T.MeshLambertMaterial({ color: c.wash, emissive: c.work, emissiveIntensity: state.dark ? .35 : 0 }));
				robotAt = V(p.x - .45, .16, p.z - 1.05); face = 0;
			} else {
				kit.add(drum(W / 2, W / 2 - .12, .5), wall, p.x, 0, p.z);
				kit.add(drum(W / 2 - .3, .5, .8), c.trim, p.x, -.65, p.z);
				kit.add(drum(W / 2 - .14, W / 2 - .14, .06), floor, p.x, .25, p.z);
				kit.add(new T.TorusGeometry(W / 2, .1, 10, 48), wall, p.x, .28, p.z, 0, Math.PI / 2);
				glassKit.add(new T.SphereGeometry(W / 2, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), "#ffffff", p.x, .28, p.z);
				glow = new T.Mesh(mergeGeometries([new T.CircleGeometry(W / 2 - .16, 40).rotateX(-Math.PI / 2).translate(p.x, .29, p.z), new T.TorusGeometry(W / 2 + .06, .09, 10, 48).rotateX(Math.PI / 2).translate(p.x, .28, p.z)].map((g) => g.toNonIndexed())), new T.MeshLambertMaterial({ color: c.wash, emissive: c.work, emissiveIntensity: .3 }));
				// The robot stands on the side of the belt that is far from the camera.
				const h = frame.heading(a.x), s = Math.cos(h) > 0 ? -1 : 1, side = at(a.x, .28, a.z + s * 1);
				robotAt = side; face = Math.atan2(p.x - side.x, p.z - side.z);
				const f = at(a.x + s * -.95, .28, a.z + s * .8);
				(FURNITURE[n.name] ?? FURNITURE.other)(kit.at(f.x, f.y, f.z, face, .5), c);
			}
			glow.receiveShadow = true; glow.visible = false;
			scene.add(glow);
			const { robot, eyes } = robotOf(c, off, paint);
			robot.position.copy(robotAt); robot.rotation.y = face;
			scene.add(robot);
			const sign = signOf(n.name, colour, c, off);
			if (isSite) sign.position.set(p.x, 2.25, p.z - 2.8);
			else { sign.position.set(p.x, 2.35, p.z - .4); billboards.push(sign); }
			scene.add(sign);
			const hit = new T.Mesh(new T.BoxGeometry(W, 2.4, isSite ? 4 : W).translate(p.x, 1.2, p.z - (isSite ? .95 : 0)));
			hit.userData = { project: project.name, room: n.name };
			hits.push(hit);
			const corner = [-1, 1].flatMap((s) => [V(p.x + s * W / 2, 0, p.z + (isSite ? 1.1 : W / 2)), V(p.x + s * W / 2, 2.7, p.z - (isSite ? 2.9 : W / 2))]);
			see(...corner);
			return { at: at(a.x, BELT, a.z), glow, robot, eyes, points: corner, chip: label(V(p.x, isSite ? 2.95 : 3.05, p.z - (isSite ? 2.8 : .4)), "run", project.name, "project") };
		}

		// Out: what waits for you, then what leaves.
		const last = spot["pull request"], pad = at(endX, 0, 0), goX = endX + (world.out ?? (isSite ? 3.6 : 4)), go = at(goX, 0, 0);
		if (isSite) {
			kit.add(box(3.2, .12, 4.2, .05), off ? c.floorOff : c.youWash, pad.x, .06, pad.z);
			if (!off) for (const s of [-1, 1]) { kit.add(box(3.2, .06, .1, .02), c.you, pad.x, .13, pad.z + s * 2.1); kit.add(box(.1, .06, 4.2, .02), c.you, pad.x + s * 1.6, .13, pad.z); }
		} else {
			kit.add(drum(2.1, 1.7, .4), off ? c.wallOff : c.wall, pad.x, -.08, pad.z);
			kit.add(drum(1.95, 1.95, .05), off ? c.floorOff : c.youWash, pad.x, .13, pad.z);
			kit.add(new T.TorusGeometry(2.05, .08, 10, 48), off ? c.mid : c.you, pad.x, .14, pad.z, 0, Math.PI / 2);
			kit.add(band(bent(rounded([V(endX + 2, .1, 0), V(goX - 1, .1, 0)])), 1, .2), c.trim);
			kit.add(drum(1.5, 1.1, .4), off ? c.wallOff : c.wall, go.x, -.08, go.z);
		}
		place.waiting = [-1.3, 0, 1.3].map((z) => at(endX, .15, z));
		wayTo("pull request>waiting", flat([last.x, last.z], [endX - 1.7, 0]));
		const ship = isSite ? truckOf(c, paint, off) : rocketOf(c, paint, off);
		ship.position.copy(go);
		scene.add(ship);
		place.ship = { mesh: ship, home: go.clone(), hold: isSite ? V(0, .72, -.7) : V(0, .5, 1.05), t: null };
		place.go = go;
		see(at(-.5, 0, 0), V(go.x + 1.5, 0, go.z + 2), V(go.x, isSite ? 2 : 4.2, go.z));

		if (isTown) {
			place.kit = kit;
			place.halls = buildShell({ project, colour, place, nodes, back, spot, c, paint, makeKit, box, painted, FONT, scene, number: frame.i });
			for (const h of place.halls) {
				see(at(h.x0, h.h, h.z0), at(h.x1, h.h, h.z1), at(h.x0, 0, h.z1));
				const hit = new T.Mesh(new T.BoxGeometry(h.x1 - h.x0, h.h, h.z1 - h.z0)); hit.position.copy(at((h.x0 + h.x1) / 2, h.h / 2, (h.z0 + h.z1) / 2)); hit.userData = { project: project.name }; hits.push(hit);
			}
		}
		const middle = place.points.reduce((m, p) => m.add(p), V(0, 0, 0)).divideScalar(place.points.length);
		const mid = isTown ? at(lead + 4.4, 6.75, -2.5) : isSite ? V(at(1.6, 0, 0).x, 1.7, place.queue[1].z - 1.4) : V(pad.x, 5.3, pad.z);
		place.middle = middle;
		place.name = label(mid, "project", project.name, "all", () => look(project.name));
		place.name.el.style.setProperty("--c", colour);
		place.padChip = label(V(pad.x, 2.1, pad.z), "you", project.name, "project");
		place.queueChip = label(place.queue[1].clone().setY(2), "", project.name, "project");
		place.shipChip = label(V(go.x, isSite ? 2.6 : 4.3, go.z), "ok", project.name, "project");
		// Anywhere on the place flies to it.
		const area = new T.Box3().setFromPoints(place.points);
		if (isSite) { const hit = new T.Mesh(new T.BoxGeometry(area.max.x - area.min.x, .4, area.max.z - area.min.z)); area.getCenter(hit.position).setY(0); hit.userData = { project: project.name }; hits.push(hit); }
		else { const hit = new T.Mesh(new T.SphereGeometry(2.2)); hit.position.copy(pad); hit.userData = { project: project.name }; hits.push(hit); }
		return place;
	}

	function buildTown() {
		buildLand({ places, c, kit, box, paint, scene, makeKit });
		for (const p of places) {
			const { plot } = p.frame, door = p.queue[2];
			p.road = avenue(plot.to);
			const way = rounded([V(avenue(plot.from) + .8, 0, 34), V(avenue(plot.from) + .8, 0, door.z + 2)], 1);
			p.drive = new T.CatmullRomCurve3(way);
			p.van = vanOf(c, paint, { makeKit, box }); p.van.userData.t = null;
			scene.add(p.van);
		}
	}

	function buildSite() {
		// One slab, like a model on a table.
		const area = new T.Box3().setFromPoints(allPoints), size = area.getSize(V(0, 0, 0)), mid = area.getCenter(V(0, 0, 0));
		const w = size.x + 7, d = size.z + 5, left = mid.x - w / 2, right = mid.x + w / 2, front = mid.z + d / 2;
		kit.add(new RoundedBoxGeometry(w, .9, d, 4, .4), c.ground, mid.x, -.46, mid.z);
		kit.add(new RoundedBoxGeometry(w + .5, .5, d + .5, 4, .25), c.trim, mid.x, -.95, mid.z);
		// The way in: one belt from the gate, past every workshop.
		const x = -21.6, gateZ = front - 1.6;
		const main = rounded([V(x, BELT, gateZ), V(x, BELT, places[0].queue[0].z - .4)]);
		kit.add(band(main, .95, .16), c.belt); kit.add(band(main.map((p) => p.clone().setY(p.y - .1)), 1.1, .1), c.trim);
		for (let k = 4; k < main.length; k += 10) kit.add(box(.8, BELT, .12), c.mid, x, BELT / 2 - .1, main[k].z);
		for (const s of [-1, 1]) kit.add(box(.35, 2.6, .5), c.wall, x + s * 1.2, 1.3, gateZ);
		kit.add(box(3.2, .55, .6), c.wall, x, 2.75, gateZ);
		kit.add(new T.SphereGeometry(.16, 16, 12), c.ok, x, 3.15, gateZ);
		allPoints.push(V(left, 0, front), V(right, 0, front), V(left, 0, mid.z - d / 2), V(right, 0, mid.z - d / 2));
		// The way out: every truck reaches one road.
		const roadX = right - 2;
		kit.add(box(2.6, .06, d - .9, .02), c.path, roadX, .02, mid.z);
		for (const p of places) {
			kit.add(box(roadX - p.go.x + 2.6, .05, 2.6, .02), c.path, (roadX + p.go.x) / 2, .015, p.go.z);
			p.road = roadX;
			p.enter = [V(x, BELT, gateZ), V(x, BELT, p.queue[0].z)];
		}
		for (let z = mid.z - d / 2 + 2; z < front - 1; z += 2) kit.add(box(.1, .02, .9, .01), c.floor, roadX, .06, z);
		// Trees where a short workshop leaves room.
		for (const p of places) for (let k = 0, tx = p.go.x + 3.4; tx < roadX - 2.2; tx += 1.9, k++) {
			const s = .8 + ((k * 7 + p.frame.i * 3) % 5) * .13, tz = p.go.z - 2.6 + ((k * 5) % 3) * .5;
			kit.add(new T.SphereGeometry(.75 * s, 20, 14), c.tree, tx, 1.25 * s, tz); kit.add(drum(.08, .1, .8, 10), c.mid, tx, .35, tz);
		}
		const table = new T.Mesh(new T.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new T.ShadowMaterial({ opacity: c.shade }));
		table.position.y = -1.2; table.receiveShadow = true;
		scene.add(table);
	}

	function buildStation() {
		// The hub is the factory.
		kit.add(drum(3.9, 3.4, 1), c.wall, 0, .1, 0); kit.add(drum(3.3, 1, 1.8), c.trim, 0, -1.2, 0);
		kit.add(drum(2.7, 3, .9), c.wall, 0, 1, 0); kit.add(drum(1.5, 1.7, .7), c.trim, 0, 1.75, 0); kit.add(drum(1.9, 1.9, .14), c.wall, 0, 2.15, 0);
		kit.add(new T.TorusGeometry(3.9, .16, 12, 64), c.wall, 0, .5, 0, 0, Math.PI / 2);
		for (let k = 0; k < 16; k++) { const t = k / 16 * Math.PI * 2; kit.add(box(.5, .3, .08), c.dark, Math.cos(t) * 2.87, 1.05, Math.sin(t) * 2.87, Math.PI / 2 - t); }
		kit.add(new T.SphereGeometry(.16, 16, 12), c.ok, 0, 3.0, -1.7); kit.add(drum(.05, .05, 1, 8), c.mid, 0, 2.5, -1.7);
		for (const p of places) p.enter = [V(0, 2.6, 0), V(p.queue[2].x * .7, 2.2, p.queue[2].z * .7)];
		const k = makeKit();
		k.add(new T.CapsuleGeometry(.62, 1.7, 8, 24).rotateZ(Math.PI / 2), c.wall, 0, .7, 0); k.add(box(1.2, .1, 3, .05), c.trim, -.5, .6, 0); k.add(box(.7, .8, .1, .04), c.trim, -1.1, 1.4, 0); k.add(box(.4, .28, .7, .1), c.dark, 1.05, .95, 0);
		vehicleIn = new T.Mesh(k.finish(), paint); vehicleIn.castShadow = true; vehicleIn.position.set(0, 2.2, 0); vehicleIn.userData.t = null;
		scene.add(vehicleIn);
		allPoints.push(V(0, 3.5, 0));
		if (state.dark) {
			let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
			const stars = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(Array.from({ length: 500 }, () => [rnd() * 260 - 130, -50, rnd() * 220 - 130]).flat(), 3));
			scene.add(new T.Points(stars, new T.PointsMaterial({ color: "#aab4d8", size: .28 })));
		}
	}
}

function truckOf(c, paint, off) {
	const k = makeKit(), body = off ? c.wallOff : c.wall;
	k.add(box(1.5, .16, 2.9), c.mid, 0, .6, -.5);
	k.add(box(1.5, 1.35, 1.1, .16), body, 0, 1.1, 1.5); k.add(box(1.3, .5, .06, .03), c.dark, 0, 1.35, 2.04); k.add(box(1.52, .4, .5, .03), c.dark, 0, 1.35, 1.6);
	for (const x of [-.65, .65]) for (const z of [-1.4, -.6, 1.4]) k.add(drum(.32, .32, .24, 20).rotateZ(Math.PI / 2), c.dark, x, .33, z);
	const m = new T.Mesh(k.finish(), paint); m.castShadow = true; return m;
}
function rocketOf(c, paint, off) {
	const k = makeKit(), body = off ? c.wallOff : c.wall;
	k.add(new T.LatheGeometry([[0, 0], [.45, 0], [.62, .6], [.66, 1.5], [.55, 2.5], [.3, 3.2], [0, 3.55]].map(([x, y]) => new T.Vector2(x, y)), 28), body, 0, .45, 0);
	k.add(drum(.3, .42, .3, 20), c.dark, 0, .35, 0); k.add(drum(.24, .24, .1, 20).rotateX(Math.PI / 2), c.dark, 0, 2.5, .62);
	for (let i = 0; i < 3; i++) { const t = i / 3 * Math.PI * 2 + Math.PI / 2 + Math.PI; k.add(box(.9, .8, .09, .04), c.mid, Math.cos(t) * .8, .6, Math.sin(t) * .8, -t); }
	k.add(box(1.1, .1, 1.1), c.mid, 0, .42, 1.05);
	const m = new T.Mesh(k.finish(), paint); m.castShadow = true; return m;
}

// --- The made-up day. The tasks outlive a change of world or theme. ---
const tasks = PROJECTS.flatMap((p) => p.tasks.map(([n, at]) => ({ n, at, project: p.name, wasBack: false })));
let nextNumber = 300;
const placeOf = (task) => places.find((p) => p.project.name === task.project);
const those = (project, at) => tasks.filter((t) => t.project === project && t.at === at);

function restOf(task) {
	const p = placeOf(task), k = those(task.project, task.at).indexOf(task);
	if (task.at === "queue") return p.queue[k];
	if (task.at === "waiting") return p.waiting[k];
	if (task.at === "merged") return p.ship.mesh.position.clone().add(p.ship.hold);
	return p.rooms[task.at].at;
}

function refresh() {
	for (const task of tasks) {
		if (task.mesh?.parent !== scene) {
			task.mesh = crateOf(task.n, placeOf(task).colour);
			if (GLOSS.includes(state.world)) task.mesh.material = task.mesh.material.map((m) => new T.MeshPhysicalMaterial({ map: m.map, roughness: .28, clearcoat: 1, clearcoatRoughness: .08 }));
			task.way = null; task.isLeaving = task.isDriven = false;
			scene.add(task.mesh);
		}
	}
	let running = 0, needs = 0;
	const mode = state.dark ? "dark" : "light", isTown = state.world === "town", c = { ...LOOK[mode], ...(isTown && TOWN_LOOK[mode]) };
	for (const p of places) {
		const name = p.project.name, count = (at) => those(name, at).length;
		let mine = 0;
		for (const [stage, room] of Object.entries(p.rooms)) {
			const isOn = count(stage) > 0;
			mine += isOn;
			room.isOn = room.glow.visible = isOn;
			room.eyes.material.color.set(isOn ? c.work : c.mid);
			if (room.setOn) { room.setOn(isOn); room.eyes.material.color.set(isOn ? "#8cc0ff" : "#1a1d24").multiplyScalar(isOn ? 1.8 : 1); }
			if (room.pane) { room.pane.color.set(isOn ? c.work : c.pane); room.pane.emissive.set(isOn ? c.work : "#000000"); room.pane.emissiveIntensity = state.dark ? .9 : .55; }
			room.chip.el.textContent = "Running"; room.chip.isEmpty = !isOn;
		}
		running += mine; needs += count("waiting");
		p.name.el.innerHTML = `${name}${mine ? `<small class="run">${mine} running</small>` : ""}${p.project.quiet ? "<small>Quiet</small>" : ""}`;
		p.update?.({ waiting: count("waiting") });
		if (isTown || composer || GLOSS.includes(state.world)) {
			// The sign on the roof has the name; the label says what goes on inside.
			const on = Object.keys(p.rooms).filter((stage) => count(stage)).map(title);
			p.name.el.classList.add("inside");
			p.name.el.classList.toggle("run", on.length > 0);
			p.name.el.textContent = on.length ? `${on.join(", ")} running` : p.project.quiet ? "Quiet" : "Nothing running";
			p.name.el.ariaLabel = `${name}: ${p.name.el.textContent}`;
		}
		p.padChip.when = "both"; p.padChip.el.textContent = `${count("waiting")} waiting for you`; p.padChip.isEmpty = !count("waiting");
		p.queueChip.el.textContent = `${count("queue")} up next`; p.queueChip.isEmpty = !count("queue");
		p.shipChip.el.textContent = "Merged"; p.shipChip.isEmpty = !count("merged");
	}
	scene.userData.light?.();
	$("#title").textContent = `${running} tasks running`;
	$("#needs").textContent = needs;
	$("#projects").innerHTML = `<button data-p="" aria-current="${!state.project}"><i></i>All projects</button>` + PROJECTS.map((p, i) => `<button data-p="${p.name}" aria-current="${state.project === p.name}"><i style="--c:var(--p${[1, 2, 4, 3][i]})"></i>${p.name}</button>`).join("");
}

function go(task, at, corners) {
	task.at = at;
	task.way = new T.CatmullRomCurve3(corners, false, "centripetal");
	task.t = 0;
	task.time = Math.max(.9, task.way.getLength() / 3.2);
	refresh();
}

/** One thing happens: a task moves on, is sent back, waits, merges, or a new one comes in. */
function happen() {
	const moves = [];
	for (const task of tasks) {
		if (task.way) continue;
		const { project: name, at } = task, p = placeOf(task), isFree = (s) => !those(name, s).length;
		const here = restOf(task).clone();
		if (at === "queue") {
			if (those(name, "queue")[0] === task && isFree(p.project.start)) moves.push(() => {
				go(task, p.project.start, p.routes["queue>" + p.project.start]);
				for (const t of those(name, "queue")) if (!t.isDriven) go(t, "queue", [t.mesh.position.clone(), restOf(t).clone()]);
			});
		} else if (at === "waiting") {
			if (those(name, "waiting")[0] === task && isFree("merged") && p.ship.t === null && those(name, "waiting").length > 1) moves.push(() => {
				task.at = "merged";
				const to = restOf(task).clone();
				go(task, "merged", [here, here.clone().lerp(to, .5).setY(2.2), to]);
				for (const t of those(name, "waiting")) go(t, "waiting", [t.mesh.position.clone(), restOf(t).clone()]);
			});
		} else if (at === "merged") {
			if (those(name, "queue").length < 3) moves.push(() => { p.ship.t = 0; task.isLeaving = true; task.way = "ship"; });
		} else {
			const order = Object.keys(p.project.stages), all = p.project.stages[at];
			const back = all.find((s) => s !== "end" && order.indexOf(s) < order.indexOf(at));
			const on = all.filter((s) => s !== back);
			const to = back && !task.wasBack && isFree(back) ? back : on[task.n % on.length];
			if (to === "end") {
				if (those(name, "waiting").length < 3) moves.push(() => { task.at = "waiting"; const end = restOf(task).clone(); go(task, "waiting", [...p.routes["pull request>waiting"], end]); });
			} else if (isFree(to)) moves.push(() => { if (to === back) task.wasBack = true; go(task, to, p.routes[`${at}>${to}`]); });
		}
	}
	moves[Math.floor(Math.random() * moves.length)]?.();
}

function comeIn(task) {
	const p = placeOf(task);
	scene.remove(task.mesh);
	Object.assign(task, { n: nextNumber++, mesh: null, wasBack: false, isLeaving: false, way: null, at: "gone" });
	tasks.push(tasks.splice(tasks.indexOf(task), 1)[0]);
	task.at = "queue";
	refresh();
	if (p.van) {
		Object.assign(task, { way: p.drive, t: 0, time: 4, isDriven: true });
		p.van.userData.t = null; p.van.visible = true;
		return;
	}
	go(task, "queue", [...p.enter, restOf(task).clone()]);
	if (state.world === "station") vehicleIn.userData.t = 0;
}

// --- Camera ---
const FROM = { steel: { turn: -.62, up: .62 }, candy: { turn: -.62, up: .64 }, ceramic: { turn: -.55, up: .62 }, town: { turn: -.5, up: .68 }, site: { turn: -.3, up: .74 }, station: { turn: -.2, up: .8 } };
const eye = { at: V(0, 0, 0), far: 60, turn: 0, up: .7 }, wanted = { ...eye, at: V(0, 0, 0) };
const basis = (turn, up) => {
	const toEye = V(Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up)), right = V(Math.cos(turn), 0, -Math.sin(turn));
	return { toEye, right, above: toEye.clone().cross(right) };
};
/** The nearest view that still shows every point. */
function aim() {
	const place = places.find((p) => p.project.name === state.project), room = place?.rooms[state.room];
	const points = room ? room.points : place ? place.points : allPoints, from = FROM[state.world];
	wanted.turn = from.turn + state.turn; wanted.up = room ? (state.world === "town" ? .8 : GLOSS.includes(state.world) ? .55 : .5) : from.up;
	const { toEye, right, above } = basis(wanted.turn, wanted.up), ty = Math.tan(T.MathUtils.degToRad(camera.fov / 2)), tx = ty * camera.aspect;
	const at = new T.Box3().setFromPoints(points).getCenter(V(0, 0, 0));
	let far = 0;
	for (let i = 0; i < 6; i++) {
		far = 0;
		let l = 9, r = -9, b = 9, t = -9;
		const rel = points.map((p) => { const q = p.clone().sub(at); return [q.dot(right), q.dot(above), q.dot(toEye)]; });
		for (const [x, y, z] of rel) far = Math.max(far, Math.abs(x) / tx + z, Math.abs(y) / ty + z);
		for (const [x, y, z] of rel) { const d = far - z; l = Math.min(l, x / d); r = Math.max(r, x / d); b = Math.min(b, y / d); t = Math.max(t, y / d); }
		at.addScaledVector(right, (l + r) / 2 * far).addScaledVector(above, (b + t) / 2 * far);
	}
	// Air for the labels above and the switch below.
	wanted.far = far * (room ? 1.9 : place ? 1.18 : GLOSS.includes(state.world) ? 1.08 : 1.12);
	wanted.at = at.addScaledVector(above, -wanted.far * ty * .04);
}
function jump() { aim(); eye.at.copy(wanted.at); Object.assign(eye, { far: wanted.far, turn: wanted.turn, up: wanted.up }); }

function look(project, room = null) {
	Object.assign(state, { project: project || null, room, turn: 0 });
	aim(); refresh(); remember();
}
function remember() {
	const q = new URLSearchParams({ world: state.world, theme: state.dark ? "dark" : "light" });
	if (state.project) q.set("project", state.project);
	if (state.room) q.set("room", state.room);
	try { history.replaceState(null, "", `?${q}`); } catch {}
	$("#back").hidden = !state.project;
	$("#back").textContent = state.room ? state.project : "All projects";
	for (const b of document.querySelectorAll("[data-world]")) if (b.tagName === "BUTTON") b.ariaPressed = String(b.dataset.world === state.world);
}

function resize() {
	const { clientWidth: w, clientHeight: h } = $("#view");
	renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
	renderer.setSize(w, h, false);
	composer?.setPixelRatio(renderer.getPixelRatio());
	composer?.setSize(w, h);
	camera.aspect = w / h;
	camera.updateProjectionMatrix();
}

const ease = (t) => t * t * (3 - 2 * t);
let last = 0, clock = 0, sinceMove = 0;
export function tick(now) {
	const s = Math.max(0, Math.min(.05, (now - last) / 1000));
	last = now; clock += s; sinceMove += s;
	if (!isStill && sinceMove > 1.6) { sinceMove = 0; happen(); }

	const pull = isStill ? 1 : 1 - Math.exp(-3.4 * s);
	eye.at.lerp(wanted.at, pull);
	for (const k of ["far", "turn", "up"]) eye[k] += (wanted[k] - eye[k]) * pull;
	const { toEye } = basis(eye.turn, eye.up);
	camera.position.copy(eye.at).addScaledVector(toEye, eye.far);
	camera.lookAt(eye.at);
	for (const b of billboards) b.quaternion.copy(camera.quaternion);

	for (const p of places) {
		for (const room of Object.values(p.rooms)) { room.move?.(clock, room.isOn && !isStill, s); room.robot.position.y = (room.robotY ?? (state.world === "station" ? .28 : .16)) + (room.isOn && !isStill ? Math.abs(Math.sin(clock * 5)) * .06 : 0); }
		p.ship.mesh.userData.fly?.(s); p.van?.userData.fly?.(s);
		const { ship, shell, van } = p;
		if (shell) {
			// Chosen: the walls sink, the roof goes up and away.
			const isOpen = state.project === p.project.name;
			shell.open += ((isOpen ? 1 : 0) - shell.open) * (isStill ? 1 : 1 - Math.exp(-4 * s));
			const o = shell.open < .002 ? 0 : shell.open;
			shell.low.scale.y = 1 - o * .9;
			shell.top.position.y = o * o * 9;
			shell.top.visible = o < .97;
			shell.top.traverse((m) => { if (m.material) { m.material.transparent = o > 0 || !!m.material.map; m.material.opacity = 1 - o; m.castShadow = o < .3 && !m.material.map; } });
		}
		// The van goes back the way it came.
		if (van && van.userData.t !== null) {
			van.userData.t -= s / 4;
			if (van.userData.t <= 0) { van.userData.t = null; van.visible = false; }
			else { van.position.copy(p.drive.getPointAt(van.userData.t)); if (!p.carry) van.rotation.y = 0; }
		}
		if (ship.t !== null) {
			ship.t += s / 5;
			const t = ship.t, m = ship.mesh;
			if (state.world === "town" || state.world === "site") {
				// Out to the road and away, then an empty one comes back.
				const x = T.MathUtils.lerp(ship.home.x, p.road, ease(Math.min(1, t * 2.4)));
				m.position.set(x, 0, ship.home.z + Math.max(0, t - .4) ** 2 * 90);
				m.rotation.y = t < .4 ? Math.sin(Math.min(1, t / .1) * Math.PI / 2) * Math.PI / 2 * (1 - ease(Math.max(0, (t - .3) / .1))) : 0;
			} else m.position.y = ship.home.y + t ** 2 * 60;
			m.scale.setScalar(Math.max(.001, 1 - ease(T.MathUtils.clamp((t - .7) / .3, 0, 1))));
			const load = tasks.find((x) => x.project === p.project.name && x.isLeaving);
			if (load) { load.mesh.position.copy(ship.hold).applyEuler(m.rotation).multiplyScalar(m.scale.x).add(m.position); load.mesh.position.y += .43 * m.scale.x; load.mesh.rotation.y = m.rotation.y; load.mesh.scale.copy(m.scale); }
			if (t >= 1) { ship.t = null; m.position.copy(ship.home); m.rotation.y = 0; m.scale.setScalar(1); if (load) comeIn(load); }
		}
	}
	if (state.world === "station" && vehicleIn.userData.t !== null) {
		const t = (vehicleIn.userData.t += s / 2.5), d = Math.max(0, 1 - t) ** 2;
		vehicleIn.position.set(-26 * d, 2.2 + 14 * d, -10 * d);
		if (t >= 1) vehicleIn.userData.t = null;
	}
	for (const task of tasks) {
		if (task.isLeaving) continue;
		if (task.way) {
			task.t += s / task.time;
			if (task.isDriven) {
				const p = placeOf(task), at = p.drive.getPointAt(ease(Math.min(1, task.t)));
				p.van.position.copy(at); if (!p.carry) p.van.rotation.y = Math.PI;
				task.mesh.position.copy(at).add(p.carry ?? V(0, 1.02, .45));
				if (task.t >= 1) {
					task.isDriven = false; p.van.userData.t = 1;
					const from = p.carry ? task.mesh.position.clone().add(V(0, -.43, 0)) : at.clone().setY(.6), rest = restOf(task).clone();
					go(task, "queue", [from, p.carry ? from.clone().lerp(rest, .5) : from.clone().lerp(rest, .5).setY(2), rest]);
				}
				continue;
			}
			if (task.t >= 1) task.way = null;
			else { task.mesh.position.copy(task.way.getPointAt(ease(task.t))); task.mesh.position.y += .43; }
		}
		if (!task.way) { task.mesh.position.copy(restOf(task)); task.mesh.position.y += .43; }
	}
	if (scene.userData.spin && !isStill) scene.userData.spin.rotation.y = clock * .5;
	renderer.info.reset();
	if (composer) composer.render(); else renderer.render(scene, camera);

	const { clientWidth: w, clientHeight: h } = $("#view"), v = V(0, 0, 0);
	for (const l of labels) {
		const isMine = l.project === state.project;
		l.el.hidden = l.isEmpty || (state.project ? !isMine || l.when === "all" : l.when === "project") || (state.room && l.when !== "project");
		if (l.el.hidden) continue;
		v.copy(l.at).project(camera);
		l.el.style.transform = `translate(${((v.x + 1) / 2 * w).toFixed(1)}px, ${((1 - v.y) / 2 * h).toFixed(1)}px) translate(-50%, -100%)`;
	}
}

// --- Hands ---
const ray = new T.Raycaster();
function under(e) {
	const r = $("canvas").getBoundingClientRect();
	ray.setFromCamera(new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
	for (const h of hits) h.updateMatrixWorld();
	const found = ray.intersectObjects(hits).map((h) => h.object.userData);
	return state.project ? (found.find((f) => f.project === state.project && f.room) ?? found[0]) : found[0];
}
let drag = null;
$("canvas").onpointerdown = (e) => { drag = { x: e.clientX, turn: state.turn, moved: false }; $("canvas").setPointerCapture(e.pointerId); };
$("canvas").onpointermove = (e) => {
	if (!drag) { $("canvas").style.cursor = under(e) ? "pointer" : "grab"; return; }
	const dx = e.clientX - drag.x;
	drag.moved ||= Math.abs(dx) > 4;
	if (drag.moved) { state.turn = T.MathUtils.clamp(drag.turn - dx * .005, -1.1, 1.1); aim(); }
};
$("canvas").onpointerup = (e) => {
	const wasDrag = drag?.moved;
	drag = null;
	if (wasDrag) return;
	const f = under(e);
	if (!f) look(null);
	else look(f.project, f.project === state.project ? (f.room ?? null) : null);
};
const goBack = () => look(state.room ? state.project : null);
$("#back").onclick = goBack;
addEventListener("keydown", (e) => { if (e.key === "Escape") goBack(); });
$("#projects").onclick = (e) => { const b = e.target.closest("button"); if (b) look(b.dataset.p); };
$("#switch").onclick = (e) => {
	const b = e.target.closest("button");
	if (!b) return;
	if (b.id === "theme") state.dark = !state.dark; else { state.world = b.dataset.world; if (b.dataset.theme) state.dark = b.dataset.theme === "dark"; }
	state.turn = 0;
	build(); remember();
};
new ResizeObserver(() => { resize(); aim(); }).observe($("#view"));

build();
remember();
renderer.setAnimationLoop(tick);
window.__world = { tick, renderer, state, look, tasks };
