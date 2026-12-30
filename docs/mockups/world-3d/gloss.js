// PROTOTYPE, throwaway. Three glossy worlds: steel (a machine per project), candy (one plant, glass tubes), ceramic (consoles, glass jars).
import * as T from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";

export const GLOSS = ["steel", "candy", "ceramic"];
const V = (x, y, z) => new T.Vector3(x, y, z);
const PALETTE = {
	steel: {
		dark: { back: "#14161b", body: "#343842", metal: "#a3a8b0", shade: "#08090b", deck: "#7d828b", power: "#ffe9d2", env: 1.15, sun: 2, bloom: .34, mirror: .55, room: "#07080a" },
		light: { back: "#cfd3d9", body: "#b4b9c1", metal: "#f2f4f6", shade: "#23262c", deck: "#dfe2e6", power: "#ffffff", env: 1, sun: 2.4, bloom: .16, mirror: .3, room: "#8b9098" },
	},
	candy: {
		dark: { back: "#352e78", body: "#4c429c", metal: "#d5d7e2", shade: "#241f55", deck: "#5d52b4", power: "#ffffff", env: .7, sun: 2.5, bloom: .22, mirror: 0, room: "#3a3670" },
		light: { back: "#b9b2ee", body: "#cdc7f7", metal: "#eceef5", shade: "#4b4494", deck: "#ddd8fc", power: "#ffffff", env: .62, sun: 2.1, bloom: .1, mirror: 0, room: "#a9a3d8" },
	},
	ceramic: {
		light: { back: "#ccd3dc", body: "#ffffff", metal: "#dfe3e8", shade: "#22252b", deck: "#eef1f5", power: "#ffffff", env: .62, sun: 2.1, bloom: .1, mirror: .32, room: "#c9ced6" },
		dark: { back: "#101216", body: "#2b2e36", metal: "#b9bec6", shade: "#0a0b0d", deck: "#3a3e48", power: "#ffffff", env: .8, sun: 1.7, bloom: .42, mirror: .45, room: "#0c0d10" },
	},
};
const BLUE = { dark: "#5aa2ff", light: "#1f6bff" }, ORANGE = "#ff6a26";
/** Brighter than white, so that the bloom finds it. */
const hot = (colour, times) => new T.Color(colour).multiplyScalar(times);

/** A photographer's studio: what the metal and the glass reflect. */
function studio(renderer, p) {
	const room = new T.Scene(), add = (colour, times, w, h, x, y, z) => {
		const lamp = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: hot(colour, times), side: T.DoubleSide }));
		lamp.position.set(x, y, z); lamp.lookAt(0, 0, 0); room.add(lamp);
	};
	room.add(new T.Mesh(new T.SphereGeometry(30, 32, 16), new T.MeshBasicMaterial({ color: p.room, side: T.BackSide })));
	add("#ffffff", 9, 14, 7, 0, 20, -4); add("#fff1e2", 7, 5, 16, -19, 7, 4); add("#dfeaff", 5, 4, 18, 18, 6, 8);
	// What a flat deck shows the camera: a soft light far behind it.
	add("#f3f6ff", 2.6, 15, 6, 11, 14, -17);
	add("#ffffff", 4, 22, 1.6, 0, 7, 20); add("#ffffff", 5, 18, 2, 0, 12, -18);
	const maker = new T.PMREMGenerator(renderer), map = maker.fromScene(room, .025).texture;
	maker.dispose();
	return map;
}

function mirror(p, y) {
	const floor = new Reflector(new T.PlaneGeometry(260, 260), {
		textureWidth: 1024, textureHeight: 768, clipBias: .002,
		shader: {
			name: "Mirror",
			uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, base: { value: new T.Color(p.back) }, much: { value: p.mirror } },
			vertexShader: "uniform mat4 textureMatrix; varying vec4 vUv; void main(){ vUv = textureMatrix * vec4(position, 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
			fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 base; uniform float much; varying vec4 vUv;
				void main(){ vec2 uv = vUv.xy / vUv.w; vec3 sum = vec3(0.); float all = 0.;
				for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) { float w = exp(-float(i*i + j*j) / 7.); sum += min(texture2D(tDiffuse, uv + vec2(float(i), float(j)) * .0022).rgb, vec3(3.)) * w; all += w; }
				gl_FragColor = vec4(mix(base, sum / all, much), 1.); }`,
		},
	});
	floor.rotateX(-Math.PI / 2); floor.position.y = y;
	return floor;
}

function arch(outer, inner, long) {
	const s = new T.Shape();
	s.moveTo(outer, 0); s.absarc(0, 0, outer, 0, Math.PI, false); s.lineTo(-inner, 0); s.absarc(0, 0, inner, Math.PI, 0, true); s.closePath();
	return new T.ExtrudeGeometry(s, { depth: long, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 3, curveSegments: 28 }).translate(0, 0, -long / 2).rotateY(Math.PI / 2);
}
/** A slab with round corners seen from above. */
function pill(w, d, h, r, soft = .14) {
	const s = new T.Shape(), x = w / 2 - soft, z = d / 2 - soft; r = Math.min(r, x, z);
	s.moveTo(-x + r, -z); s.lineTo(x - r, -z); s.absarc(x - r, -z + r, r, -Math.PI / 2, 0); s.lineTo(x, z - r); s.absarc(x - r, z - r, r, 0, Math.PI / 2);
	s.lineTo(-x + r, z); s.absarc(-x + r, z - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -z + r); s.absarc(-x + r, -z + r, r, Math.PI, Math.PI * 1.5);
	return new T.ExtrudeGeometry(s, { depth: h - soft * 2, bevelEnabled: true, bevelSize: soft, bevelThickness: soft, bevelSegments: 5, curveSegments: 20 }).rotateX(-Math.PI / 2).translate(0, soft, 0);
}
const pipe = (points, r) => new T.TubeGeometry(new T.CatmullRomCurve3(points, false, "centripetal"), points.length * 10, r, 14);
const drum = (a, b, h, n = 36) => new T.CylinderGeometry(a, b, h, n);
const ball = (r) => new T.SphereGeometry(r, 24, 18);

export function buildGloss(ctx) {
	const { style, dark, scene, renderer, PROJECTS, layOut, makeKit, box, band, rounded, painted, label, look, FONT, title, hits, allPoints } = ctx;
	const mode = dark ? "dark" : "light", p = PALETTE[style][mode], blue = BLUE[mode];
	scene.background = new T.Color(p.back);
	scene.environment = studio(renderer, p);
	scene.environmentIntensity = p.env;
	scene.userData.bloom = p.bloom;

	// --- Materials: colour is painted on the shape, so each one is a single draw. ---
	const physical = (more) => new T.MeshPhysicalMaterial({ vertexColors: true, ...more });
	const isMetal = style === "steel";
	const materials = {
		body: physical(isMetal ? { metalness: .85, roughness: .36, clearcoat: .3, clearcoatRoughness: .5 } : { metalness: 0, roughness: .3, clearcoat: 1, clearcoatRoughness: .1 }),
		metal: physical({ metalness: 1, roughness: .2 }),
		deck: physical(isMetal ? { metalness: 1, roughness: .3 } : { metalness: 0, roughness: .38, clearcoat: .7, clearcoatRoughness: .2 }),
		tint: physical({ metalness: isMetal ? .35 : 0, roughness: .25, clearcoat: 1, clearcoatRoughness: .06 }),
		shade: physical({ metalness: .3, roughness: .25, clearcoat: 1 }),
		power: new T.MeshBasicMaterial({ vertexColors: true }),
		ground: physical({ metalness: 0, roughness: .62 }),
		glass: physical({ metalness: 0, roughness: .03, transparent: true, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false }),
	};
	// Clear in the middle, bright at the edge and where a lamp shines: that is what makes it glass.
	materials.glass.onBeforeCompile = (shader) => {
		shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
			float edge = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.6);
			vec3 shine = totalSpecular;
			#ifdef USE_CLEARCOAT
				shine += (clearcoatSpecularDirect + clearcoatSpecularIndirect) * material.clearcoat;
			#endif
			float bright = max(shine.r, max(shine.g, shine.b));
			diffuseColor.a = clamp(.035 + edge * .5 + bright * .5, 0., .9);
			outgoingLight = min(mix(vec3(${dark ? ".78, .84, 1." : "1."}), outgoingLight, .45), vec3(1.1));
			#include <opaque_fragment>`);
	};
	const colours = { body: p.body, metal: p.metal, deck: p.deck, shade: p.shade, power: p.power, ground: p.body, glass: "#ffffff" };
	const kits = Object.fromEntries(Object.keys(materials).map((k) => [k, makeKit()])), used = new Set();
	const put = (name, geometry, x = 0, y = 0, z = 0, turn = 0, tilt = 0, colour = colours[name]) => { used.add(name); kits[name].add(geometry, colour, x, y, z, turn, tilt); };

	const sun = new T.DirectionalLight("#ffffff", p.sun);
	sun.position.set(-16, 34, 20); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
	Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 32, bottom: -32, near: -20, far: 100 });
	sun.shadow.radius = 6; sun.shadow.normalBias = .06;
	scene.add(sun);
	// From the front, so that the sides are not black.
	const fill = new T.DirectionalLight("#dfe6ff", p.sun * .4); fill.position.set(-14, 7, 26); scene.add(fill);
	// A fixed number of lamps, moved to the rooms that work: changing their number would rebuild every material.
	const lamps = Array.from({ length: 6 }, () => { const l = new T.PointLight(blue, 0, 7, 1.6); scene.add(l); return l; });

	// --- Where things stand. ---
	const W = 3, gap = { steel: .6, candy: 1.3, ceramic: .7 }[style], step = W + gap, lead = 4, canFold = style !== "ceramic", foldZ = 5.4;
	const PLOTS = {
		steel: [[-23, 1.9, -9.6], [-3.5, 1.9, -9.6], [-23, 1.9, 5.5], [3.5, 1.9, 6.3]],
		candy: [[5, 3, -9.4, 1], [-5, 3, -9.4, -1], [5, 0, 7.4, 1], [-5, 0, 7.4, -1]],
		ceramic: [[-15, 1.3, -14], [-15, 1.3, -7.6], [-15, 1.3, 3.8], [-15, 1.3, 11.4]],
	}[style];

	const halo = painted(128, 128, (g) => { const f = g.createRadialGradient(64, 64, 0, 64, 64, 64); f.addColorStop(0, "rgb(255 255 255 / 1)"); f.addColorStop(.45, "rgb(255 255 255 / .35)"); f.addColorStop(1, "rgb(255 255 255 / 0)"); g.fillStyle = f; g.fillRect(0, 0, 128, 128); });
	const pool = (colour, w, d, at, much) => { const m = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: halo, color: colour, transparent: true, opacity: much, depthWrite: false, blending: dark ? T.AdditiveBlending : T.NormalBlending })); m.position.copy(at); m.renderOrder = 1; scene.add(m); return m; };
	const places = PROJECTS.map((project, i) => {
		const { nodes, back, cols } = layOut(project), off = !!project.quiet, [px, py, pz, way = 1] = PLOTS[i];
		const at = (x, y, z) => V(px + x * way, py + y, pz + z), bent = (points) => points.map((q) => at(q.x, q.y, q.z));
		const colour = project.colour[mode === "dark" ? 1 : 0], tone = new T.Color(colour).lerp(new T.Color(p.body), off ? .8 : 0).getStyle();
		const isFolded = canFold && cols > 4, half = Math.ceil(cols / 2);
		const place = { project, colour, rooms: {}, points: [], routes: {}, frame: { i } };
		const see = (...v) => { place.points.push(...v); allPoints.push(...v); };
		// ponytail: a long line folds once; a Blueprint that is long AND branches is not drawn well.
		const spot = {};
		for (const n of nodes) {
			const isSecond = isFolded && n.col >= half, k = isSecond ? cols - 1 - n.col + (half * 2 - cols) : n.col;
			spot[n.name] = { x: lead + W / 2 + k * step, z: isSecond ? foldZ : n.row * 5, dir: isSecond ? -1 : 1 };
		}
		const farX = lead + (isFolded ? half : cols) * step - gap;
		const end = isFolded ? { x: lead - 2.1, z: foldZ, dir: -1 } : { x: farX + gap + 1.6, z: 0, dir: 1 };
		const rows = Math.max(...Object.values(spot).map((s) => s.z));
		const area = { x0: -.4, x1: isFolded ? farX + 1.9 : end.x + 1.7, z0: -3, z1: rows + (back.length ? 3.1 : 1.5) };
		const wide = area.x1 - area.x0, deep = area.z1 - area.z0, mid = at((area.x0 + area.x1) / 2, 0, (area.z0 + area.z1) / 2);

		// --- The ground each project stands on. ---
		if (style === "steel") {
			put("body", box(wide, 1.5, deep, .3), mid.x, py - .87, mid.z);
			put("shade", box(wide - .7, .5, deep - .7, .1), mid.x, .22, mid.z);
			const nx = Math.round(wide / 3), nz = Math.round(deep / 2.4), w = (wide - .5) / nx, d = (deep - .5) / nz;
			for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) put("deck", box(w - .05, .12, d - .05, .05), mid.x - wide / 2 + .25 + w * (a + .5), py - .07, mid.z - deep / 2 + .25 + d * (b + .5), 0, 0, new T.Color(p.deck).offsetHSL(0, 0, ((a * 5 + b * 3) % 4) * .022 - .03).getStyle());
			const front = mid.z + deep / 2, side = mid.x + wide / 2;
			for (let k = 0; k < 3; k++) if (!off) { put("power", box(.13, .62, .05, .03), side - 1.5 + k * .34, py - .85, front + .01, 0, 0, hot(p.power, dark ? 1.6 : 1)); }
			for (const z of [-.28, .28]) put("metal", pipe([V(0, -.35, 0), V(.42, -.35, 0), V(.5, 0, 0), V(.42, .35, 0), V(0, .35, 0)], .075), side - .02, py - .9, mid.z + z * 3);
			for (let k = 0; k < 6; k++) put("shade", box(.05, .1, 1.5, .02), side + .005, py - .6 - k * .16, mid.z - deep / 2 + 1.4);
			for (const x of [-1, 1]) for (const z of [-1, 1]) put("metal", drum(.09, .09, .05, 16), mid.x + x * (wide / 2 - .4), py + .0, mid.z + z * (deep / 2 - .4));
		} else if (style === "candy") {
			put("ground", box(wide + .9, py + 1.6, deep + 1.6, .32), mid.x, (py - 1.6) / 2 - .03, mid.z + .2);
			const front = mid.z + deep / 2 + 1, left = mid.x - wide / 2;
			if (py) {
				// Steel pipes and vents on the wall of the upper level.
				for (const k of [0, 1]) put("metal", pipe([V(left + 3 + k * .1, py - .7 - k * .5, front - .3), V(left + 3, py - .7 - k * .5, front + .3), V(left + 3.5, py - .7 - k * .5, front + .42), V(left + 9, py - .7 - k * .5, front + .42), V(left + 9.5, py - .7 - k * .5, front + .3), V(left + 9.5, py - .7 - k * .5, front - .3)], .16));
				for (const x of [11, 13.2]) for (let k = 0; k < 5; k++) put("shade", box(1.6, .1, .08, .03), left + x, py - .6 - k * .24, front + .02);
			}
		} else {
			put("body", pill(wide, deep, .9, 2.1, .2), mid.x, py - .92, mid.z);
			put("metal", pill(wide - .5, deep - .5, .16, 1.9, .05), mid.x, py - 1.06, mid.z);
			put("deck", pill(wide - .9, deep - .9, .06, 1.75, .02), mid.x, py - .045, mid.z);
		}

		// --- Tracks. ---
		const track = (points, isBack, isOpen) => {
			const line = bent(points);
			put("metal", band(line, 1.28, .08).translate(0, .06, 0));
			put(isBack && style !== "steel" ? "tint" : "shade", band(line, 1.06, .06).translate(0, .1, 0), 0, 0, 0, 0, 0, isBack && style !== "steel" ? tone : p.shade);
			for (let k = 2; k < line.length - 1; k += 4) {
				const a = line[k], b = line[k + 1], turn = Math.atan2(-(b.z - a.z), b.x - a.x);
				if (Math.abs(b.y - a.y) < .02) for (const s of [-1, 1]) { const u = V(0, 0, s * .1).applyAxisAngle(V(0, 1, 0), turn); put("metal", box(.28, .02, .06, .01), a.x + u.x, a.y + .115, a.z + u.z, turn + s * .75); }
			}
			if (style !== "candy" || isOpen) return;
			// Candy: glass all the way, with a coloured collar at both ends.
			const curve = new T.CatmullRomCurve3(line.map((q) => q.clone().setY(q.y + .52)));
			put("glass", new T.TubeGeometry(curve, line.length * 2, .82, 24));
			for (const t of [.0, 1]) {
				const q = curve.getPoint(t), d = curve.getTangent(t), turn = Math.atan2(d.x, d.z), tilt = -Math.asin(d.y);
				put("tint", new T.TorusGeometry(.84, .15, 16, 36), q.x, q.y, q.z, turn, tilt, tone);
				put("tint", new T.TorusGeometry(.86, .09, 12, 36), q.x + d.x * (t ? -.24 : .24), q.y, q.z + d.z * (t ? -.24 : .24), turn, tilt, tone);
			}
		};
		const flat = (...xz) => rounded(xz.map(([x, z]) => V(x, 0, z)));
		const line = (key, points) => { place.routes[key] = bent(points).map((q) => q.setY(q.y + .12)); };
		const port = (s, k) => [s.x + k * s.dir * W / 2, s.z];
		const first = spot[project.start], y0 = .12;
		track(flat([-.1, 0], port(first, -1)), false, true);
		place.queue = [0, 1, 2].map((k) => at(lead - .75 - k * 1.2, y0, 0));
		line(`queue>${project.start}`, flat([lead - .75, 0], [first.x, first.z]));
		for (const n of nodes) {
			const a = spot[n.name];
			track(flat(port(a, -1), port(a, 1)), false, true);
			for (const next of project.stages[n.name]) {
				if (next === "end") { track(flat(port(a, 1), [end.x - end.dir * 1.3, end.z]), false, true); line("pull request>waiting", flat([a.x, a.z], [end.x - end.dir * 1.3, end.z])); continue; }
				const b = spot[next], isBack = back.some(([f, t]) => f === n.name && t === next);
				let points;
				if (isBack && style === "candy") points = Array.from({ length: 36 }, (_, k) => V(T.MathUtils.lerp(a.x, b.x, k / 35), Math.sin(k / 35 * Math.PI) * 1.6, a.z + Math.sin(k / 35 * Math.PI) * 2.3 + .4));
				else if (isBack) { const x0 = a.x + W / 2 + gap / 2, x1 = b.x - W / 2 - gap / 2, z = a.z + 2.2; points = flat([x0, a.z + .5], [x0, z], [x1, z], [x1, b.z + .5]); }
				else if (a.dir !== b.dir) { const x = Math.max(a.x, b.x) + W / 2 + .75; points = flat(port(a, 1), [x, a.z], [x, b.z], port(b, -1)); }
				else if (a.z === b.z) points = flat(port(a, 1), port(b, -1));
				else { const x = b.x - W / 2 - gap / 2; points = flat(port(a, 1), [x, a.z], [x, b.z], port(b, -1)); }
				track(points, isBack);
				line(`${n.name}>${next}`, [V(a.x, 0, a.z), ...points, V(b.x, 0, b.z)]);
			}
		}

		// --- Rooms: a machine behind the track, a robot, a light. ---
		for (const n of nodes) {
			const s = spot[n.name], q = at(s.x, 0, s.z), size = style === "ceramic" ? .74 : 1, body = off ? new T.Color(p.body).lerp(new T.Color(p.shade), .25).getStyle() : p.body;
			const main = style === "candy" ? ["tint", tone] : ["body", body], K = Object.fromEntries(Object.keys(kits).map((k) => [k, (g, x, y, z, turn = 0, tilt = 0, c = k === "tint" ? tone : k === "power" ? (off ? p.shade : hot(p.power, dark ? 1.3 : 1)) : colours[k]) => { used.add(k); kits[k].at(q.x, q.y, q.z, 0, size).add(g, c, x, y, z, turn, tilt); }]));
			K.main = (g, x, y, z, turn, tilt) => K[main[0]](g, x, y, z, turn, tilt, main[1]);
			const group = new T.Group(); group.position.copy(q); group.scale.setScalar(size); scene.add(group);
			const live = (draw) => { const part = new T.Group(); draw((name, g, x = 0, y = 0, z = 0, turn = 0, tilt = 0) => { const k = makeKit(); k.add(g, name === "tint" ? tone : colours[name] ?? p.body, x, y, z, turn, tilt); const m = new T.Mesh(k.finish(), materials[name]); m.castShadow = name !== "glass"; part.add(m); }); group.add(part); return part; };
			const light = new T.MeshBasicMaterial({ color: p.shade }), lit = (g, x = 0, y = 0, z = 0) => { const m = new T.Mesh(g, light); m.position.set(x, y, z); return m; };
			const move = (MACHINES[n.name] ?? MACHINES.other)({ K, live, lit, group, box, p });
			// Under the crate: blue only while a task is here.
			const glow = pool(blue, 4.4, 4.6, q.clone().add(V(0, .035, -.5)), dark ? .6 : .5);
			if (style === "ceramic") { const ring = new T.Mesh(new T.TorusGeometry(1.5, .07, 12, 64).rotateX(Math.PI / 2).translate(0, .06, -.72), light); ring.position.copy(q); scene.add(ring); }
			else for (const z of [-.76, .76]) { const bar = new T.Mesh(box(W - .5, .07, .1, .03), light); bar.position.set(q.x, q.y + .09, q.z + z); scene.add(bar); }
			if (style === "ceramic") {
				const jar = new T.LatheGeometry([[1.47, 0], [1.47, 2.1], [1.4, 2.5], [1.15, 2.85], [.7, 3.08], [0, 3.16]].map(([x, y]) => new T.Vector2(x, y)), 48);
				put("glass", jar, q.x, q.y + .05, q.z - .72);
				put("metal", new T.TorusGeometry(1.47, .05, 12, 64), q.x, q.y + .03, q.z - .72, 0, Math.PI / 2);
				put("tint", drum(.2, .26, .16), q.x, q.y + 3.24, q.z - .72, 0, 0, tone); put("tint", ball(.17), q.x, q.y + 3.42, q.z - .72, 0, 0, tone);
			}
			const { robot, visor } = robotOf({ makeKit, box, materials, p, off, style, tone });
			robot.position.copy(at(s.x, 0, s.z)).add(V(-1.05 * size, 0, -.95 * size)); robot.scale.setScalar(style === "ceramic" ? .72 : .95); robot.rotation.y = .75;
			scene.add(robot);
			// The stage's name stands on the ground in front of its machine.
			const plate = new T.Mesh(new T.PlaneGeometry(2.3, .46).rotateX(-Math.PI / 2 + .5), new T.MeshBasicMaterial({ transparent: true, map: painted(560, 112, (g, w, h) => {
				g.fillStyle = dark ? "rgb(10 11 14 / .92)" : "rgb(255 255 255 / .95)"; g.beginPath(); g.roundRect(0, 0, w, h, 56); g.fill();
				g.globalAlpha = off ? .5 : 1; g.fillStyle = dark ? "#f5f5f6" : "#17161a"; g.font = `650 64px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(title(n.name), w / 2, h / 2 + 5, w - 50);
			}) }));
			plate.position.set(q.x - (n.name === "pull request" ? .75 : 0), q.y + .28, q.z + 1.12); scene.add(plate);
			const hit = new T.Mesh(new T.BoxGeometry(W, 3, 4).translate(q.x, q.y + 1.5, q.z - .8)); hit.userData = { project: project.name, room: n.name }; hits.push(hit);
			const points = [-1, 1].flatMap((k) => [V(q.x + k * W / 2, q.y, q.z + 1.3), V(q.x + k * W / 2, q.y + 3.1, q.z - 2.4)]);
			see(...points);
			place.rooms[n.name] = {
				at: at(s.x, y0, s.z), glow, robot, eyes: visor, points, robotY: q.y, move,
				chip: label(V(q.x, q.y + (style === "ceramic" ? 3.75 : 3.35), q.z - 1.2), "run", project.name, "project"),
				setOn(isOn) { light.color.copy(isOn ? hot(blue, dark ? 2.6 : 1.5) : new T.Color(style === "steel" ? p.shade : p.metal)); },
			};
		}

		// --- What waits for you: a tray that glows orange, only when something is in it. ---
		const pad = at(end.x, 0, end.z), lip = new T.MeshBasicMaterial({ color: p.shade });
		put("shade", box(2.5, .14, 4, .06), pad.x, pad.y + .06, pad.z);
		const rim = new T.Group();
		for (const s of [-1, 1]) { rim.add(new T.Mesh(box(2.6, .3, .13, .06).translate(0, .16, s * 2), lip), new T.Mesh(box(.13, .3, 4.1, .06).translate(s * 1.26, .16, 0), lip)); }
		rim.position.copy(pad); scene.add(rim);
		const tray = new T.PointLight(ORANGE, 0, 6, 1.6); tray.position.copy(pad).add(V(0, 1.6, 0)); if (!off) scene.add(tray);
		const warm = pool(ORANGE, 5, 6.4, pad.clone().add(V(0, .03, 0)), dark ? .6 : .45);
		place.waiting = [-1.3, 0, 1.3].map((z) => at(end.x, .14, end.z + z));
		place.update = ({ waiting }) => { warm.visible = waiting > 0; lip.color.copy(waiting ? hot(ORANGE, dark ? 2 : 1.25) : new T.Color(p.metal)); tray.intensity = waiting ? (style === "steel" ? 3.5 : dark ? 3 : 1) : 0; };

		// --- Merged work leaves under a drone; new work comes the same way, or out of the core. ---
		const go = pad.clone().add(V(end.dir * way * 1.1, 3.6, end.z ? 1.2 : -2.2));
		const ship = droneOf({ makeKit, box, materials, p, tone, off });
		ship.position.copy(go); scene.add(ship);
		place.ship = { mesh: ship, home: go.clone(), hold: V(0, -1.75, 0), t: null }; place.go = go;
		if (style !== "candy") {
			const q = at(.4, 0, 0);
			place.drive = new T.CatmullRomCurve3([q.clone().add(V(-13, 15, -7)), q.clone().add(V(-4, 6.4, -2)), q.clone().add(V(0, 3.2, 0))]);
			place.van = droneOf({ makeKit, box, materials, p, tone, off }); place.van.visible = false; place.van.userData.t = null; scene.add(place.van);
			place.carry = V(0, -1.75, 0);
		}

		// The project's name, on the front of what it stands on.
		const long = Math.min(style === "ceramic" ? 6.4 : 8, wide - 4), high = style === "ceramic" ? .62 : .95;
		const name = new T.Mesh(new T.PlaneGeometry(long, high), new T.MeshBasicMaterial({ transparent: true, map: painted(Math.round(long / high * 160), 160, (g, w, h) => {
			g.globalAlpha = off ? .5 : 1; g.fillStyle = colour; g.beginPath(); g.roundRect(4, 14, 132, 132, 34); g.fill();
			g.textBaseline = "middle"; g.textAlign = "center"; g.fillStyle = "#fff"; g.font = `800 96px ${FONT}`; g.fillText(project.name[0].toUpperCase(), 70, 86);
			g.textAlign = "start"; g.fillStyle = dark || style === "steel" && dark ? "#ffffff" : "#17161a"; g.font = `720 116px ${FONT}`; g.fillText(project.name, 166, 84, w - 170);
		}) }));
		const front = mid.z + deep / 2 + (style === "candy" ? 1.02 : .02);
		name.position.set(mid.x - wide / 2 + long / 2 + 1.1 + (style === "ceramic" ? 1 : 0), py - (style === "ceramic" ? .47 : .87), front);
		if (style === "candy") name.position.y = py - (py ? 2.2 : .62);
		scene.add(name);

		see(at(area.x0, -1, area.z1), at(area.x1, -1, area.z1), at(area.x0, 0, area.z0), go.clone().setY(go.y + .5));
		const hit = new T.Mesh(new T.BoxGeometry(wide, 1.6, deep)); hit.position.set(mid.x, py - .8, mid.z); hit.userData = { project: project.name }; hits.push(hit);
		place.name = label(at(lead - 1, 0, 0).add(V(0, 2.5, -1.6)), "project", project.name, "all", () => look(project.name));
		place.padChip = label(pad.clone().add(V(0, 1.7, 0)), "you", project.name, "project");
		place.queueChip = label(place.queue[1].clone().add(V(0, 1.7, 0)), "", project.name, "project");
		place.shipChip = label(go.clone().add(V(0, .7, 0)), "ok", project.name, "project");
		return place;
	});

	scene.userData.light = () => {
		const on = places.flatMap((q) => Object.values(q.rooms)).filter((r) => r.isOn);
		lamps.forEach((l, i) => { l.intensity = on[i] ? (style === "steel" ? 3.5 : dark ? 3 : 1) : 0; if (on[i]) l.position.copy(on[i].at).add(V(.3, 1.9, 1)); });
	};

	// --- The room they all stand in. ---
	if (style === "candy") {
		put("ground", box(320, 1, 320, .1), 0, -2.1, 0, 0, 0, p.back);
		core();
		// Stairs from one level to the other.
		for (const s of [-1, 1]) for (let k = 0; k < 7; k++) put("ground", box(2.6, .46 * (7 - k), .62, .06), s * 2.1, -1.6 + .23 * (7 - k), .2 + k * .6 - 3, 0, 0, p.deck);
	} else {
		scene.add(mirror(p, 0));
		const shadow = new T.Mesh(new T.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), new T.ShadowMaterial({ opacity: dark ? .5 : .2 }));
		shadow.position.y = .02; shadow.receiveShadow = true; scene.add(shadow);
	}
	/** One factory: all crates come out of the glass core. */
	function core() {
		const z = -6.6, y = 3;
		put("body", drum(2.5, 2.8, 5.2, 8), 0, y - 2.4, z); put("metal", new T.TorusGeometry(1.95, .12, 14, 56), 0, y + .25, z, 0, Math.PI / 2);
		put("glass", drum(1.8, 1.8, 3.4, 48), 0, y + 1.95, z); put("body", drum(2.2, 2.1, .5, 48), 0, y + 3.8, z); put("tint", drum(1.6, 1.7, .3, 48), 0, y + 4.15, z, 0, 0, "#f4f2ff");
		put("power", drum(1.5, 1.5, .08, 48), 0, y + .28, z, 0, 0, hot("#ffffff", 1.05));
		const cube = new T.Mesh(box(1.5, 1.5, 1.5, .22), new T.MeshPhysicalMaterial({ color: "#f4f2ff", roughness: .15, clearcoat: 1 })); cube.position.set(0, y + 1.95, z); cube.castShadow = true; scene.add(cube);
		scene.userData.spin = cube;
		for (const q of places) {
			const door = q.queue[2], way = Math.sign(door.x), points = [V(way * 2, y - .6, z), V(way * 3.2, y - .6, z + (door.z > 0 ? 1.4 : -.4)), V(way * 3.6, door.y + 1.1, door.z - .6), V(door.x - way * .5, door.y + .6, door.z)];
			const curve = new T.CatmullRomCurve3(points, false, "centripetal");
			put("glass", new T.TubeGeometry(curve, 60, .8, 22));
			for (const t of [.02, 1]) { const c = curve.getPoint(t), d = curve.getTangent(t); put("tint", new T.TorusGeometry(.84, .15, 16, 36), c.x, c.y, c.z, Math.atan2(d.x, d.z), -Math.asin(d.y), q.project.quiet ? p.deck : q.colour); }
			q.enter = curve.getPoints(24).map((c) => c.setY(c.y - .45));
		}
	}
	for (const name of used) {
		const mesh = new T.Mesh(kits[name].finish(), materials[name]);
		mesh.castShadow = name !== "glass" && name !== "power"; mesh.receiveShadow = name !== "glass";
		if (name === "glass") mesh.renderOrder = 2;
		scene.add(mesh);
	}
	return places;
}

// --- One machine for each kind of stage. The track is at z 0; machines stand behind it and work over it. Each returns how it moves. ---
const wave = (t, speed) => Math.sin(t * speed);
const MACHINES = {
	triage({ K, live, box }) {
		K.main(box(2, 1, 1.4, .26), 0, .5, -1.75); K.metal(drum(.7, .7, .1), 0, 1.03, -1.75); K.tint(drum(.64, .64, .2), 0, 1.14, -1.75);
		K.glass(drum(.56, .56, 1.1), 0, 1.75, -1.75); K.tint(drum(.68, .68, .26), 0, 2.4, -1.75);
		for (let i = 0; i < 9; i++) K[i % 3 ? "metal" : "tint"](ball(.17), Math.cos(i * 2.4) * .3, 1.36 + Math.floor(i / 3) * .26, -1.75 + Math.sin(i * 2.4) * .3);
		K.metal(pipe([V(.5, 1.9, -1.75), V(1, 1.95, -1.7), V(1.1, 1.7, -1.1), V(1.05, 1.5, -.55)], .11)); K.shade(box(.9, .42, .06), -.35, .55, -1.04); K.power(box(.5, .06, .03, .01), -.4, .6, -1);
		const fan = live((a) => { for (let i = 0; i < 4; i++) a("metal", box(.86, .05, .2, .02), 0, 0, 0, i * Math.PI / 4); a("shade", drum(.14, .14, .16), 0, .03, 0); });
		fan.position.set(0, 2.6, -1.75);
		return (t, on, s) => { fan.rotation.y += s * (on ? 9 : .6); };
	},
	architect({ K, live, box }) {
		K.main(box(2.5, .85, 1.4, .2), 0, .42, -1.75); K.metal(box(2.5, 1.62, .1, .05), 0, 1.72, -1.98, 0, -.22); K.shade(box(2.34, 1.46, .1, .05), 0, 1.73, -1.95, 0, -.22);
		for (let i = 0; i < 4; i++) K.power(box(1.9 - i * .35, .045, .03, .01), -.1 - i * .17, 1.35 + i * .25, -1.8 - i * .054, 0, -.22);
		const pen = live((a) => { a("metal", box(.1, 1.7, .1, .03), 0, 0, 0, 0, -.22); a("tint", box(.34, .34, .24, .08), 0, .1, .06, 0, -.22); });
		pen.position.set(0, 1.76, -1.8);
		return (t, on) => { pen.position.x = on ? wave(t, 1.7) * .95 : .95; };
	},
	implement({ K, live, lit, group, box }) {
		K.main(box(1.3, 3, 1.15, .2), 0, 1.5, -2.05); K.metal(box(1.42, .16, 1.27, .06), 0, 2.2, -2.05); K.shade(box(.56, .9, .06, .03), 0, 1.35, -1.47);
		for (const x of [-.12, .12]) K.power(box(.07, .7, .04, .02), x, 1.35, -1.44);
		K.metal(box(.5, .42, 1.9, .1), 0, 2.72, -1); K.metal(drum(.12, .12, .3), .35, 3.1, -2.3); K.metal(drum(.09, .09, .4), -.3, 3.15, -2.3);
		const head = live((a) => { a("tint", box(.82, .8, .82, .2)); a("metal", drum(.2, .05, .36), 0, -.56, 0); a("metal", drum(.3, .3, .1), 0, -.42, 0); });
		head.position.set(0, 2.5, 0);
		const beam = lit(drum(.035, .035, 1), 0, 1.5, 0); group.add(beam);
		return (t, on) => { head.position.y = 2.5 + (on ? wave(t, 6) * .16 : 0); head.position.x = on ? wave(t, 1.3) * .28 : 0; beam.visible = on; beam.position.x = head.position.x; beam.scale.y = head.position.y - 1.78; beam.position.y = 1.02 + beam.scale.y / 2; };
	},
	qa({ K, live, lit, box }) {
		K.main(arch(1.28, 1.02, .4), -.95, .1, 0); K.main(box(2.3, 1.2, .9, .2), 0, .6, -2.05);
		for (const x of [-.65, 0, .65]) { K.metal(drum(.27, .27, .08).rotateX(Math.PI / 2), x, .72, -1.58); K.shade(drum(.21, .21, .1).rotateX(Math.PI / 2), x, .72, -1.57); K.metal(drum(.16, .16, .5), x, 1.4, -2.05); K.tint(ball(.17), x, 1.7, -2.05); }
		const ring = live((a) => a("metal", arch(1.12, 1.06, .1))), light = lit(arch(1.05, 1, .05)); ring.add(light);
		ring.position.set(-.5, .1, 0);
		return (t, on) => { ring.position.x = on ? wave(t, 2) * .85 : -.7; };
	},
	review({ K, live, box }) {
		K.main(drum(.62, .85, .55), .7, .27, -1.9); K.metal(drum(.11, .11, 2.1), .7, 1.4, -1.9); K.tint(ball(.22), .7, 2.45, -1.9);
		K.main(box(1.2, .95, .8, .18), -.55, .47, -2.1); K.shade(box(.9, .5, .05, .03), -.55, .56, -1.7); K.power(box(.5, .06, .03, .01), -.62, .66, -1.67); K.power(box(.32, .06, .03, .01), -.71, .48, -1.67);
		const lens = live((a) => { a("tint", new T.TorusGeometry(.72, .12, 18, 44)); a("metal", new T.TorusGeometry(.6, .05, 12, 44)); a("glass", drum(.62, .62, .06).rotateX(Math.PI / 2)); a("metal", drum(.08, .08, .9), .62, .62, -.1, 0, 0); });
		lens.position.set(0, 1.85, -.35); lens.rotation.x = -.55;
		return (t, on) => { lens.position.x = on ? wave(t, 1.5) * .6 : .3; lens.position.y = 1.85 + (on ? wave(t, 3) * .08 : 0); };
	},
	docs({ K, live, box }) {
		K.main(box(2.1, 1.25, 1.4, .24), 0, .62, -1.8); K.shade(box(1.5, .16, .1, .04), 0, .78, -1.09); K.metal(box(1.7, .08, .8, .03), 0, 1.3, -1.8);
		for (let i = 0; i < 6; i++) K.body(box(1.2, .05, .7, .02), .02 * (i % 3), 1.37 + i * .06, -1.8, .03 * (i % 2), 0, "#ffffff");
		K.power(box(.3, .08, .03, .01), .7, .4, -1.08); K.metal(drum(.16, .16, 1.7).rotateZ(Math.PI / 2), 0, 1.95, -2.3); K.tint(drum(.2, .2, .2).rotateZ(Math.PI / 2), .9, 1.95, -2.3); K.tint(drum(.2, .2, .2).rotateZ(Math.PI / 2), -.9, 1.95, -2.3);
		const sheet = live((a) => { const k = box(1.15, .03, .75, .01); a("metal", k); });
		sheet.position.set(0, .74, -1);
		return (t, on) => { sheet.position.z = -1.15 + (on ? ((t * .7) % 1) * .55 : 0); };
	},
	"pull request"({ K, live, box }) {
		K.main(arch(1.3, .98, 1), .95, .1, 0); K.metal(arch(1.36, 1.3, .12), .95, .1, 0); K.main(box(1.9, 1.5, 1, .24), -.2, .75, -2.05); K.shade(box(1.2, .6, .05, .03), -.25, .9, -1.54);
		K.power(box(.7, .07, .03, .01), -.35, 1.02, -1.51); K.power(box(.42, .07, .03, .01), -.49, .82, -1.51);
		for (const x of [-.7, -.4]) K.metal(pipe([V(x, 1.4, -2.2), V(x, 2.1, -2.2), V(x + .15, 2.35, -2.1), V(x + .8, 2.35, -2), V(x + 1.35, 2.1, -1.3), V(x + 1.55, 1.35, -.6)], .1));
		const stamp = live((a) => { a("tint", drum(.34, .34, .3)); a("metal", drum(.08, .08, .9), 0, .5, 0); });
		stamp.position.set(-.15, 1.9, 0);
		return (t, on) => { stamp.position.y = 1.95 + (on ? Math.abs(wave(t, 3)) * .45 : .4); };
	},
	other({ K, box }) {
		K.main(box(2.2, 1.2, 1.2, .24), 0, .6, -1.8); K.shade(box(1.5, .6, .05, .03), 0, .75, -1.2); K.power(box(.9, .06, .03, .01), -.15, .8, -1.17);
	},
};

function robotOf({ makeKit, box, materials, p, off, style, tone }) {
	const robot = new T.Group(), add = (name, list) => { const k = makeKit(); for (const [g, x, y, z, turn = 0, tilt = 0] of list) k.add(g, name === "tint" ? tone : name === "suit" ? (style === "steel" ? p.metal : "#ffffff") : p[name], x, y, z, turn, tilt); const m = new T.Mesh(k.finish(), materials[name === "suit" ? (style === "steel" ? "metal" : "body") : name]); m.castShadow = true; robot.add(m); };
	const limb = (r, l) => new T.CapsuleGeometry(r, l, 6, 16);
	add("suit", [[limb(.11, .2), -.13, .2, 0], [limb(.11, .2), .13, .2, 0], [limb(.25, .26), 0, .66, 0], [ball(.31), 0, 1.2, 0], [limb(.08, .26), -.34, .72, .1, 0, -.7], [limb(.08, .26), .34, .72, .1, 0, -.7], [drum(.015, .015, .26, 8), .14, 1.55, -.05]]);
	add("tint", [[box(.36, .42, .18, .07), 0, .72, -.27], [ball(.05), .14, 1.7, -.05]]);
	add("shade", [[new T.SphereGeometry(.235, 24, 18).scale(1.05, .82, 1), 0, 1.21, .1]]);
	const visor = new T.Mesh(new T.SphereGeometry(.215, 24, 18).scale(1, .72, 1), new T.MeshBasicMaterial({ color: p.shade }));
	visor.position.set(0, 1.21, .13); robot.add(visor);
	return { robot, visor };
}

function droneOf({ makeKit, box, materials, p, tone, off }) {
	const drone = new T.Group(), add = (name, list, colour) => { const k = makeKit(); for (const [g, x = 0, y = 0, z = 0, turn = 0, tilt = 0] of list) k.add(g, colour ?? p[name], x, y, z, turn, tilt); const m = new T.Mesh(k.finish(), materials[name]); m.castShadow = true; drone.add(m); };
	const arms = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
	add("metal", [[ball(.36).scale(1, .55, 1)], ...arms.map(([x, z]) => [box(1.15, .08, .12, .03), x * .42, .02, z * .42, -Math.atan2(z, x)]), ...arms.map(([x, z]) => [new T.TorusGeometry(.42, .025, 8, 36), x * .82, .12, z * .82, 0, Math.PI / 2]), ...[-1, 1].map((x) => [drum(.012, .012, .9, 6), x * .3, -.45, 0])]);
	add("tint", [[new T.TorusGeometry(.34, .05, 10, 36), 0, 0, 0, 0, Math.PI / 2], ...arms.map(([x, z]) => [drum(.07, .09, .18, 14), x * .82, .1, z * .82])], tone);
	const blades = arms.map(([x, z]) => { const k = makeKit(); k.add(box(.76, .015, .07, .005), p.shade); const m = new T.Mesh(k.finish(), materials.shade); m.position.set(x * .82, .2, z * .82); drone.add(m); return m; });
	drone.userData.fly = (s) => { if (!off) for (const b of blades) b.rotation.y += s * 28; };
	return drone;
}
