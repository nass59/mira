// PROTOTYPE, throwaway. The town: one building per project, its shape made from the Blueprint, its roof lifted when it is chosen.
import * as T from "three";

export const TOWN_LOOK = {
	light: { ground: "#7fae55", path: "#cfc8ba", floor: "#f4eee2", wall: "#fbf6ec", trim: "#cdbfa8", mid: "#a39a8b", road: "#403f46", line: "#f3efe4", glass: .2, pane: "#59616b", solar: "#39414f", leaf: ["#4f8a3a", "#5f9a43", "#3f7a37"], trunk: "#7a4f33", facade: ["#ecd9ba", "#d8d5cd", "#e3c5a8", "#cfcabf"], hemi: 1.55, sun: 2.5 },
	dark: { ground: "#26361f", path: "#45433f", floor: "#57524b", wall: "#776f64", trim: "#5d564c", mid: "#6f6a62", road: "#19191d", line: "#77736a", pane: "#1d2026", solar: "#1b202a", leaf: ["#29452a", "#304f2c", "#223d27"], trunk: "#3d2c21", facade: ["#75695a", "#64625f", "#73604f", "#4a4845"], hemi: 1.25, sun: 1.35 },
};

const MIDDLE = { x: 29, z: 14 };
/** Where the four buildings stand, and the avenue each one gets its crates from and sends its truck to. */
const PLOTS = [
	{ x: 2.6, z: 0, from: 0, to: 57.4 },
	{ x: 2.6, z: 9.9, from: 0, to: 30.9 },
	{ x: 2.6, z: 24.8, from: 0, to: 30.9 },
	{ x: 33.4, z: 14.4, from: 30.9, to: 57.4 },
];
export const TOWN = {
	W: 3.2, gap: 1.4, lead: 3.6, out: 3, rowOf: (n) => n.row * 5.4,
	frames: () => PLOTS.map((plot, i) => ({ i, plot, heading: () => 0, place: (x, y, z) => new T.Vector3(x + plot.x - MIDDLE.x, y, z + plot.z - MIDDLE.z) })),
};
export const avenue = (x) => x - MIDDLE.x;
export const street = (z) => z - MIDDLE.z;

/** The Blueprint's footprint: one long hall, and a lower wing where it branches or sends work back. */
export function footprint({ nodes, back }, spot) {
	const { W, gap } = TOWN, xs = nodes.map((n) => spot[n.name].x);
	const halls = [{ x0: Math.min(...xs) - W / 2 - .2, x1: Math.max(...xs) + W / 2 + .2, z0: -3.1, z1: 1.6, h: 3.8 }];
	for (const n of nodes.filter((n) => n.row > 0)) {
		// ponytail: one wing for each second-row room, reaching to the last column.
		halls.push({ x0: spot[n.name].x - W / 2 - gap - .3, x1: Math.max(...xs) - W / 2 + .1, z0: 1.6, z1: spot[n.name].z + 1.6, h: 2.6 });
	}
	for (const [a, b] of back) halls.push({ x0: spot[b].x - W / 2 - gap - .2, x1: spot[a].x + W / 2 + gap + .2, z0: 1.6, z1: 3.3, h: 2.3 });
	return halls;
}

export function buildShell({ project, colour, place, nodes, back, spot, c, paint, makeKit, box, painted, FONT, scene, number }) {
	const at = place.frame.place, halls = footprint({ nodes, back }, spot), off = project.quiet, facade = c.facade[number];
	const walls = makeKit(), roof = makeKit();
	halls.forEach((r, k) => {
		const w = r.x1 - r.x0, d = r.z1 - r.z0, m = at((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2), y = r.h / 2;
		for (const s of [-1, 1]) {
			walls.add(box(w, r.h, .16, .02), facade, m.x, y, m.z + s * (d / 2 - .08));
			walls.add(box(.16, r.h, d, .02), facade, m.x + s * (w / 2 - .08), y, m.z);
			// The doors the belts go through.
			if (k === 0) walls.add(box(.24, 1.55, 1.6, .02), c.dark, m.x + s * (w / 2 - .06), .78, at(0, 0, 0).z);
		}
		place.kit.add(box(w - .1, .1, d - .1, .01), c.trim, m.x, .06, m.z);
		walls.add(box(w + .12, .3, d + .12, .02), c.trim, m.x, .15, m.z);
		roof.add(box(w + .24, .2, d + .24, .03), c.wall, m.x, r.h + .1, m.z);
		roof.add(box(w - .3, .06, d - .3, .01), c.trim, m.x, r.h + .22, m.z);
		for (const s of [-1, 1]) { roof.add(box(w + .24, .24, .16, .02), c.wall, m.x, r.h + .3, m.z + s * (d / 2 + .04)); roof.add(box(.16, .24, d + .24, .02), c.wall, m.x + s * (w / 2 + .04), r.h + .3, m.z); }
	});
	// Panels between the skylights, and air machines: a roof is mostly what you see from above.
	const main = halls[0];
	for (const n of nodes.filter((n) => n.row === 0)) for (const s of [-.5, .5]) {
		const p = at(spot[n.name].x + s * 1.45, main.h + .38, .72);
		roof.add(box(1.3, .06, .95, .02), number % 2 ? c.mid : c.solar, p.x, p.y, p.z, 0, .22);
	}
	for (const x of [main.x1 - .9, main.x1 - 1.9]) { const p = at(x, main.h + .5, -2.4); roof.add(box(.7, .6, .7, .05), c.mid, p.x, p.y, p.z); }
	// The project's name, on the roof.
	const width = Math.min(8.6, main.x1 - main.x0 - 3), high = width * .2, sign = at(main.x0 + width / 2 + .5, main.h + .75 + high / 2, -2.55);
	const tone = new T.Color(colour).lerp(new T.Color(c.mid), off ? .72 : 0).getStyle();
	roof.add(box(width, high, .28, .1), tone, sign.x, sign.y, sign.z);
	for (const s of [-.4, 0, .4]) roof.add(box(.14, 1, .14, .02), c.dark, sign.x + s * width, main.h + .5, sign.z - .1);
	const text = painted(1280, 256, (g) => {
		g.fillStyle = tone; g.fillRect(0, 0, 1280, 256);
		g.fillStyle = "#fff"; g.beginPath(); g.roundRect(48, 44, 168, 168, 40); g.fill();
		g.textBaseline = "middle"; g.textAlign = "center"; g.fillStyle = tone; g.font = `800 124px ${FONT}`; g.fillText(project.name[0].toUpperCase(), 132, 136);
		g.fillStyle = "#fff"; g.textAlign = "start"; g.font = `750 150px ${FONT}`; g.fillText(project.name, 262, 132, 970);
	});
	const board = new T.Mesh(new T.PlaneGeometry(width - .2, high - .16), new T.MeshBasicMaterial({ map: text, transparent: true }));
	board.position.set(sign.x, sign.y, sign.z + .15);

	const low = new T.Mesh(walls.finish(), paint), top = new T.Group(), hat = new T.Mesh(roof.finish(), paint.clone());
	top.add(hat, board); low.castShadow = low.receiveShadow = hat.castShadow = hat.receiveShadow = true;
	// Glass is grey, so that blue only ever says "running".
	for (const n of nodes) {
		const s = spot[n.name], hall = n.row ? halls[1] : main;
		const pane = new T.MeshLambertMaterial({ color: c.pane, transparent: true });
		const front = at(s.x, n.row ? 1.55 : 3.1, hall.z1), light = at(s.x, hall.h + .3, s.z - 1.05);
		const window = new T.Mesh(box(2.7, n.row ? 1.1 : .75, .1, .03), pane), skylight = new T.Mesh(box(2.3, .22, 1.7, .05), pane);
		window.position.set(front.x, front.y, front.z + .02); skylight.position.copy(light);
		low.add(window); top.add(skylight);
		place.rooms[n.name].pane = pane;
	}
	scene.add(low, top);
	place.shell = { low, top, open: 0 };
	return halls;
}

/** Roads, grass and trees. Nothing here looks like a project. */
export function buildLand({ places, c, kit, box, paint, scene, makeKit }) {
	const roads = [], road = (x, z, w, d) => { kit.add(new T.BoxGeometry(w, .05, d), c.road, x, .045, z); roads.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2]); };
	const FAR = 90, walk = (x, z, w, d) => kit.add(new T.BoxGeometry(w, .1, d), c.path, x, -.01, z);
	const ground = new T.Mesh(new T.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ color: c.ground }));
	ground.position.y = -.03; ground.receiveShadow = true; scene.add(ground);
	const ways = { across: [4.4, 19.4, 30.6].map(street), along: [[0, -FAR], [30.9, 4.4 - 14], [57.4, -FAR]].map(([x, z]) => [avenue(x), z]) };
	for (const z of ways.across) { walk(0, z, FAR * 2, 4.4); }
	for (const [x, z] of ways.along) walk(x, (z + FAR) / 2, 4.8, FAR - z);
	for (const z of ways.across) road(0, z, FAR * 2, 3.2);
	for (const [x, z] of ways.along) { road(x, (z + FAR) / 2, 3.6, FAR - z); }
	const onRoad = (list, v, r) => list.some((o) => Math.abs(o - v) < r);
	for (const z of ways.across) for (let x = -FAR; x < FAR; x += 2.4) if (!onRoad(ways.along.map(([a]) => a), x, 2.6)) kit.add(new T.BoxGeometry(1.1, .02, .1), c.line, x, .075, z);
	for (const [x, from] of ways.along) for (let z = from + 3; z < FAR; z += 2.4) if (!onRoad(ways.across, z, 2.4)) kit.add(new T.BoxGeometry(.1, .02, 1.1), c.line, x, .075, z);
	// Each building's yard, up to its avenues.
	const yards = places.map((p) => {
		const { plot } = p.frame, front = Math.max(...p.halls.map((h) => h.z1));
		const x0 = avenue(plot.from) + 2, x1 = p.go.x + 1.2, z0 = street(plot.z) - 3.7, z1 = street(plot.z) + front + .7;
		walk((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0);
		if (avenue(plot.to) - p.go.x > 4) road((p.go.x + avenue(plot.to)) / 2 - .4, p.go.z, avenue(plot.to) - p.go.x + 1.2, 3.6);
		return [x0, x1, z0, z1];
	});

	let seed = 11;
	const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	const isFree = (x, z, r) => ![...roads, ...yards].some(([a, b, d, e]) => x > a - r && x < b + r && z > d - r && z < e + r);
	const flat = (g) => { const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return f; };
	const shapes = [0, 1, 2].map((k) => {
		const t = makeKit();
		t.add(new T.CylinderGeometry(.1, .15, 1, 6), c.trunk, 0, .5, 0);
		if (k === 2) { t.add(flat(new T.ConeGeometry(.85, 1.5, 7)), c.leaf[2], 0, 1.4, 0); t.add(flat(new T.ConeGeometry(.62, 1.3, 7)), c.leaf[2], 0, 2.2, 0); }
		else t.add(flat(new T.IcosahedronGeometry(1, 1)), c.leaf[k], 0, 1.75, 0);
		return { geometry: t.finish(), spots: [] };
	});
	const plant = (x, z, size, k) => shapes[k].spots.push([x, z, size]);
	// Street trees in a line, then woods that thicken away from the town.
	for (const z of ways.across) for (const s of [-1, 1]) for (let x = -34; x < 36; x += 2.7) if (isFree(x, z + s * 2.75, .75)) plant(x, z + s * 2.75, .62, 0);
	const taken = [];
	for (let i = 0; i < 2600 && taken.length < 520; i++) {
		const x = rnd() * 150 - 75, z = rnd() * 130 - 80, isTown = Math.abs(x) < 33 && z > -20 && z < 20;
		if (!isFree(x, z, 1.5) || (isTown && rnd() > .35) || taken.some(([a, b]) => Math.hypot(a - x, b - z) < 1.7)) continue;
		taken.push([x, z]);
		plant(x, z, .75 + rnd() * .6, Math.floor(rnd() * 3));
	}
	for (const { geometry, spots } of shapes) {
		const trees = new T.InstancedMesh(geometry, paint, spots.length), one = new T.Object3D();
		spots.forEach(([x, z, size], i) => { one.position.set(x, 0, z); one.rotation.y = i; one.scale.setScalar(size); one.updateMatrix(); trees.setMatrixAt(i, one.matrix); });
		trees.castShadow = trees.receiveShadow = true; trees.frustumCulled = false;
		scene.add(trees);
	}
}

export function vanOf(c, paint, { makeKit, box }) {
	const k = makeKit();
	k.add(box(1.3, .16, 2.6), c.mid, 0, .5, 0); k.add(box(1.3, 1, .9, .14), c.wall, 0, .95, 1.1); k.add(box(1.1, .4, .06, .03), c.dark, 0, 1.15, 1.54);
	for (const x of [-.58, .58]) for (const z of [-.8, .9]) k.add(new T.CylinderGeometry(.28, .28, .2, 16).rotateZ(Math.PI / 2), c.dark, x, .28, z);
	const van = new T.Mesh(k.finish(), paint); van.castShadow = true; van.visible = false;
	return van;
}
