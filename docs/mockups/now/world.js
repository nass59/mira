// Throwaway mock-up of the World: the factory as one isometric production line. Rooms are steps, crates are issues.
// It draws the same views as Now (`read` in app.js) and stores nothing but where each crate was, to move it from there.
const World = (() => {
	// Camera: x runs right along the line, y comes towards you, z goes up.
	const A = (28 * Math.PI) / 180;
	const [CX, SX, CY, SY, CZ] = [Math.cos(A), Math.sin(A) * 0.545, Math.sin(A), Math.cos(A) * 0.545, 0.839];
	const px = (x, y, z = 0) => [x * CX - y * CY, x * SX + y * SY - z * CZ];
	const pt = (...p) => px(...p).map((n) => n.toFixed(2)).join(" ");
	const poly = (cls, ...points) => `<path class="${cls}" d="M${points.map((p) => pt(...p)).join("L")}Z"/>`;
	const line = (cls, ...points) => `<path class="${cls}" d="M${points.map((p) => pt(...p)).join("L")}"/>`;
	const tint = (colour, ...parts) => `<g style="--c:var(--${colour})">${parts.join("")}</g>`;

	// Each solid shows its top, its front (towards you) and its right side.
	const box = (x, y, z, w, d, h) => poly("t", [x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h])
		+ poly("f", [x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h])
		+ poly("r", [x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]);

	function drum(x, y, z, r, h) {
		const [cx, low] = px(x, y, z);
		const high = low - h * CZ;
		const ry = r * 0.545;

		return `<path class="f" d="M${cx - r} ${high}V${low}A${r} ${ry} 0 0 0 ${cx + r} ${low}V${high}Z"/><path class="shade" d="M${cx + r * 0.35} ${high}V${low + ry * 0.93}A${r} ${ry} 0 0 0 ${cx + r} ${low}V${high}Z"/><ellipse class="t" cx="${cx}" cy="${high}" rx="${r}" ry="${ry}"/>`;
	}

	const dot = (cls, x, y, z, r) => { const [cx, cy] = px(x, y, z); return `<circle class="${cls}" cx="${cx}" cy="${cy}" r="${r}"/>`; };
	// Text painted on a wall or on the front of a crate.
	const paint = (cls, x, y, z, text, attrs = "") => { const [e, f] = px(x, y, z); return `<text class="${cls}" ${attrs} transform="matrix(${CX} ${SX} 0 ${CZ} ${e} ${f})">${text}</text>`; };
	const wallPane = (cls, x, z, w, h, y = 0) => poly(cls, [x, y, z], [x + w, y, z], [x + w, y, z + h], [x, y, z + h]);

	const DEPTH = 172;
	const WALL = 92;
	const BENCH = 15;
	const BELT = { y: 98, d: 26, z: 9 };
	const RETURN = { y: 138, d: 18, z: 6 };
	const ROOMS = [
		{ stage: "triage", x: 112, w: 128, benches: [118, 178] },
		{ stage: "implement", x: 240, w: 190, benches: [246, 308, 370] },
		{ stage: "review", x: 430, w: 128, benches: [436, 496] },
		{ stage: "pr", x: 558, w: 106, benches: [580] },
	];
	const END = 664;
	const YOU = { x: 682, w: 122 };
	const TRUCK = { x: 828, y: 54, w: 92, d: 46, z: 14 };

	function building() {
		const width = END - ROOMS[0].x;
		const left = ROOMS[0].x;
		const seams = [];

		for (let x = left + 21; x < END; x += 21) {
			seams.push(line("seam", [x, 0, 0], [x, DEPTH, 0]));
		}

		for (let y = 24; y < DEPTH; y += 24) {
			seams.push(line("seam", [left, y, 0], [END, y, 0]));
		}

		return tint("ground", box(-14, -8, -12, 966, DEPTH + 22, 6))
			+ tint("floor", box(left, -6, -6, width, DEPTH + 6, 6))
			+ ROOMS.map((room) => `<g class="lit" data-room="${room.stage}">${poly("inlay", [room.x + 4, 3, 0], [room.x + room.w - 4, 3, 0], [room.x + room.w - 4, 92, 0], [room.x + 4, 92, 0])}</g>`).join("")
			+ seams.join("")
			+ tint("wall", box(left, -6, 0, width, 6, WALL))
			+ line("trim", [left, 0, 5], [END, 0, 5]) + line("trim", [left, 0, WALL - 5], [END, 0, WALL - 5])
			+ ROOMS.map(decor).join("")
			+ ROOMS.slice(1).map((room) => tint("wall", box(room.x - 2, 0, 0, 4, 34, 62)) + line("trim", [room.x - 2, 34, 56], [room.x + 2, 34, 56])).join("");
	}

	// What hangs on each room's wall says what the room is for.
	function decor({ stage, x, w }) {
		const sign = tint("sign", wallPane("f", x + 8, 68, w - 16, 18))
			+ paint("sign-name", x + 14, 0, 73.5, NAMES[stage])
			+ `<g class="lamp" data-lamp="${stage}">${dot("bulb", x + w - 15, 0, 77, 3)}</g>`;
		const things = {
			triage: () => tint("metal", box(x + 12, 0, 40, 46, 7, 2)) + ["shop", "sign", "notes", "sign", "shop", "metal"].map((colour, i) => tint(colour, box(x + 15 + i * 6, 0, 42, 4.5, 6, 12 + (i % 3) * 2))).join("")
				+ tint("paper", wallPane("f", x + 72, 32, 36, 28)) + [0, 1, 2, 3].map((i) => line("rule", [x + 77, 0, 54 - i * 5], [x + 103 - (i % 2) * 8, 0, 54 - i * 5])).join(""),
			implement: () => tint("board", wallPane("f", x + 12, 28, 62, 34)) + Array.from({ length: 24 }, (_, i) => dot("peg", x + 18 + (i % 8) * 7, 0, 34 + Math.floor(i / 8) * 11, 0.7)).join("")
				+ tint("metal", wallPane("f", x + 20, 38, 3, 19) + wallPane("f", x + 16.5, 53, 10, 5) + wallPane("f", x + 34, 36, 3, 14) + wallPane("f", x + 32.5, 48, 6, 9) + wallPane("f", x + 48, 36, 18, 3) + wallPane("f", x + 50, 40, 4, 16))
				+ tint("sign", wallPane("f", x + 92, 26, 76, 36)) + wallPane("glass", x + 95, 29, 70, 30) + [22, 34, 14, 28].map((length, i) => line("code", [x + 100 + (i % 2) * 6, 0, 53 - i * 6], [x + 100 + (i % 2) * 6 + length, 0, 53 - i * 6])).join(""),
			review: () => tint("paper", wallPane("f", x + 12, 28, 38, 34)) + [0, 1, 2, 3].map((i) => line("tick", [x + 16, 0, 54 - i * 7], [x + 18, 0, 52 - i * 7], [x + 21, 0, 57 - i * 7]) + line("rule", [x + 25, 0, 54 - i * 7], [x + 44 - (i % 2) * 5, 0, 54 - i * 7])).join("")
				+ tint("sign", wallPane("f", x + 66, 28, 48, 34)) + wallPane("glass", x + 69, 31, 45 - 3, 28) + line("code", [x + 73, 0, 52], [x + 88, 0, 52]) + line("code add", [x + 73, 0, 46], [x + 100, 0, 46]) + line("code cut-out", [x + 73, 0, 40], [x + 93, 0, 40]),
			pr: () => tint("metal", box(x + 20, 0, 40, 46, 7, 2)) + tint("wood", box(x + 24, 0, 42, 12, 6, 9) + box(x + 38, 0, 42, 10, 6, 13)) + tint("sign", box(x + 51, 0, 42, 11, 6, 7)),
		};

		return sign + things[stage]();
	}

	function bench(stage, x) {
		const legs = [[x + 2, 34], [x + 47, 34], [x + 2, 60], [x + 47, 60]].map(([lx, ly]) => box(lx, ly, 0, 3, 3, BENCH - 3)).join("");
		const tools = {
			// A lamp over the desk, a screen, a frame that lights what is under it, a roll of tape.
			triage: tint("metal", drum(x + 46, 56, BENCH, 3.4, 1.4) + line("arm", [x + 46, 56, BENCH + 1], [x + 46, 56, BENCH + 17], [x + 38, 56, BENCH + 21])) + tint("sign", drum(x + 37, 56, BENCH + 18, 4, 3)),
			implement: tint("metal", box(x + 34, 51, BENCH, 12, 6, 1.4)) + tint("sign", box(x + 31, 53, BENCH + 4, 18, 2.4, 12)) + wallPane("screen", x + 32.4, BENCH + 5.4, 15.2, 9.2, 55.4),
			review: "",
			pr: tint("wood", drum(x + 40, 54, BENCH, 5, 4)) + tint("paper", drum(x + 40, 54, BENCH + 4, 2, 0.4)),
		};

		return tint("metal", legs) + tint("wood", box(x, 32, BENCH - 3, 52, 32, 3)) + tools[stage];
	}

	const arch = (x) => tint("metal", box(x + 1, 58, BENCH, 3, 3, 26) + box(x + 29, 58, BENCH, 3, 3, 26) + box(x + 1, 58, BENCH + 26, 31, 3, 3));

	function belt({ y, d, z }, from, to, chevron, mark) {
		const rollers = [];

		for (let x = from + 8; x < to; x += 8) {
			rollers.push(line("roller", [x, y + 2, z], [x, y + d - 2, z]));
		}

		const marks = [];

		for (let x = from + 30; x < to - 10; x += 62) {
			marks.push(line(mark, [x, y + d / 2 - 4, z], [x + 5 * chevron, y + d / 2, z], [x, y + d / 2 + 4, z]));
		}

		const feet = [];

		for (let x = from + 6; x < to; x += 60) {
			feet.push(box(x, y + d - 4, 0, 4, 3, z - 4));
		}

		return tint("metal", feet.join("")) + tint("belt", box(from, y, z - 4, to - from, d, 4)) + rollers.join("") + marks.join("");
	}

	function yard() {
		const plank = (x, y) => tint("wood", ...[0, 9, 18, 27].map((step) => box(x, y + step, 0, 58, 6, 4)));

		return plank(18, 30) + plank(18, 88)
			+ `<g class="lit you" data-room="you">${poly("inlay", [YOU.x, 22, -6], [YOU.x + YOU.w, 22, -6], [YOU.x + YOU.w, 150, -6], [YOU.x, 150, -6])}</g>`
			+ line("kerb", [YOU.x, 22, -6], [YOU.x + YOU.w, 22, -6], [YOU.x + YOU.w, 150, -6], [YOU.x, 150, -6], [YOU.x, 22, -6])
			+ tint("shadow", poly("f", [TRUCK.x - 2, TRUCK.y + 6, -6], [TRUCK.x + 124, TRUCK.y + 6, -6], [TRUCK.x + 124, TRUCK.y + TRUCK.d + 6, -6], [TRUCK.x - 2, TRUCK.y + TRUCK.d + 6, -6]))
			+ [TRUCK.x + 18, TRUCK.x + 72, TRUCK.x + 108].map(wheel).join("")
			+ tint("metal", box(TRUCK.x, TRUCK.y, 6, TRUCK.w + 30, TRUCK.d, 4)) + tint("wood", box(TRUCK.x, TRUCK.y, 10, TRUCK.w, TRUCK.d, 4))
			+ [1, 2, 3].map((i) => line("seam", [TRUCK.x, TRUCK.y + i * 11.5, 14], [TRUCK.x + TRUCK.w, TRUCK.y + i * 11.5, 14])).join("");
	}

	const plane = (x, y, z) => { const [e, f] = px(x, y, z); return `matrix(${CX} ${SX} 0 ${CZ} ${e} ${f})`; };
	const wheel = (x) => `<g transform="${plane(x, TRUCK.y + TRUCK.d + 1, 1)}"><circle class="tyre" r="7.5"/><circle class="hub" r="3.2"/></g>`;

	function cab() {
		const x = TRUCK.x + TRUCK.w + 3;
		const y = TRUCK.y;
		const front = y + TRUCK.d;

		return tint("ok", box(x, y, 8, 28, TRUCK.d, 34)) + wallPane("glass", x + 6, 25, 16, 12, front)
			+ poly("glass", [x + 28, y + 5, 24], [x + 28, front - 5, 24], [x + 28, front - 5, 38], [x + 28, y + 5, 38])
			+ poly("light", [x + 28, y + 4, 12], [x + 28, y + 11, 12], [x + 28, y + 11, 16], [x + 28, y + 4, 16]) + poly("light", [x + 28, front - 11, 12], [x + 28, front - 4, 12], [x + 28, front - 4, 16], [x + 28, front - 11, 16])
			+ line("seam", [x, front, 22], [x + 28, front, 22]);
	}

	// Drawn around its own feet, then moved into place.
	const robot = () => tint("bot", drum(0, 0, 0, 8.5, 26))
		+ tint("metal", drum(0, 0, 9, 8.7, 2))
		+ `<g class="head">${tint("bot", box(-8, -7, 29, 16, 14, 13))}${wallPane("face", -6.4, 31.5, 12.8, 8, 7)}${dot("eye", -2.8, 7, 35.6, 1.5)}${dot("eye", 3, 7, 35.6, 1.5)}${line("arm", [0, 0, 42], [0, 0, 48])}${dot("tip", 0, 0, 49, 1.8)}</g>`;

	const SIZE = 22;
	const crate = (issue) => `<g class="flag">${line("pole", [4, 4, 18], [4, 4, 42])}${poly("cloth", [4, 4, 42], [18, 4, 38], [4, 4, 33])}</g>`
		+ box(0, 0, 0, SIZE, SIZE, 18) + poly("tape", [8, 0, 18], [14, 0, 18], [14, SIZE, 18], [8, SIZE, 18])
		+ line("seam", [0, SIZE, 13.5], [SIZE, SIZE, 13.5]) + line("seam", [SIZE, SIZE, 13.5], [SIZE, 0, 13.5])
		+ paint("number", SIZE / 2, SIZE, 4, `#${issue}`, 'text-anchor="middle"');

	// Where each kind of crate stands. Beyond the last place they stack.
	const grid = (x, y, z, columns, rows, dx, dy) => (index) => {
		const layer = Math.floor(index / (columns * rows));
		const at = index % (columns * rows);

		return { x: x + (at % columns) * dx, y: y + Math.floor(at / columns) * dy, z: z + layer * 18 };
	};
	const PLACES = {
		queue: grid(21, 36, 4, 2, 2, 28, 58),
		you: grid(YOU.x + 12, 42, -6, 3, 2, 36, 56),
		truck: grid(TRUCK.x + 5, TRUCK.y + 12, 14, 3, 1, 28, 0),
	};

	const el = document.createElement("div");
	const bots = ROOMS.flatMap(({ stage, benches }) => benches.map((x) => ({ stage, x })));
	const at = (x, y, z) => `translate(${pt(x, y, z)})`;

	el.className = "world";
	el.innerHTML = `<header class="head"></header>
		<div class="scene panel"><svg viewBox="-108 -70 990 446" role="group" aria-label="The factory">
			${building()}${yard()}
			${bots.map((bot, i) => `<g class="bot" data-bot="${i}" transform="${at(bot.x + 39, 22, 0)}">${robot()}</g>`).join("")}
			${bots.map((bot) => bench(bot.stage, bot.x)).join("")}
			${belt(BELT, 84, YOU.x - 4, 1, "chevron")}${belt(RETURN, 262, 520, -1, "chevron back-mark")}
			<g class="actors"><g data-fixed="cab">${cab()}</g></g>
			<g class="arches">${ROOMS[2].benches.map(arch).join("")}</g>
			<g class="says"></g>
			<g class="places"></g>
		</svg></div><ul class="panel rows doing"></ul>`;

	const find = (selector) => el.querySelector(selector);
	const actors = find(".actors");
	const crates = new Map();
	const still = matchMedia("(prefers-reduced-motion: reduce)");
	const depth = ({ x, y, z }) => (x + SIZE / 2) * CY + (y + SIZE / 2) * CX + z * 0.2;
	const cabAt = { node: find("[data-fixed]"), now: { x: TRUCK.x + TRUCK.w + 10, y: TRUCK.y + 24, z: 10 } };

	// Off the bench, along the belt, onto the next place. What review sends back takes the front belt.
	function route(from, to, isBack) {
		const lane = isBack ? { y: RETURN.y - 2, z: RETURN.z } : { y: BELT.y + 2, z: BELT.z };
		const points = [from, { x: from.x, ...lane }, { x: to.x, ...lane }, to];
		const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y, p.z - points[i].z));
		const total = lengths.reduce((sum, length) => sum + length, 0);

		return { points, lengths, total, start: performance.now(), time: Math.min(2200, 500 + total * 5) };
	}

	function along({ points, lengths, total, start, time: length }, now) {
		const t = Math.min(1, (now - start) / length);
		let left = (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2) * total;
		const leg = lengths.findIndex((size, i) => { if (left <= size || i === lengths.length - 1) { return true; } left -= size; return false; });
		const part = lengths[leg] === 0 ? 1 : Math.min(1, left / lengths[leg]);
		const mix = (key) => points[leg][key] + (points[leg + 1][key] - points[leg][key]) * part;

		return t === 1 ? null : { x: mix("x"), y: mix("y"), z: mix("z") };
	}

	let frame = 0;
	function move(now) {
		let isMoving = false;

		for (const item of crates.values()) {
			if (item.path) {
				const spot = along(item.path, now);

				item.now = spot ?? item.to;
				item.path = spot ? item.path : undefined;
				isMoving ||= spot !== null;
			}

			item.node.setAttribute("transform", at(item.now.x, item.now.y, item.now.z));
		}

		const order = [...crates.values(), cabAt].sort((a, b) => depth(a.now) - depth(b.now)).map((item) => item.node);

		if (order.some((node, i) => actors.children[i] !== node)) {
			actors.append(...order);
		}

		frame = isMoving ? requestAnimationFrame(move) : 0;
	}

	function put(key, spot, about) {
		let item = crates.get(key);

		if (item === undefined) {
			const node = document.createElementNS("http://www.w3.org/2000/svg", "g");
			node.innerHTML = crate(about.issue);
			node.setAttribute("role", "button");
			node.setAttribute("tabindex", "0");
			node.style.setProperty("--c", `var(--${short(about.project) === "atlas-shop" ? "shop" : "notes"})`);
			item = { node, now: spot, to: spot };
			node.addEventListener("click", () => item.open());
			node.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); item.open(); } });
			crates.set(key, item);
			actors.append(node);
		}

		const hasMoved = ["x", "y", "z"].some((axis) => item.to[axis] !== spot[axis]);

		if (hasMoved) {
			item.to = spot;
			item.path = still.matches ? undefined : route(item.now, spot, about.isBack);
			item.now = still.matches ? spot : item.now;
		}

		item.open = about.open;
		item.node.setAttribute("class", `crate ${about.waits ? "waits" : ""}`);
		item.node.setAttribute("aria-label", about.words);
		item.node.dataset.key = `crate-${key}`;
		item.seen = true;
	}

	function places(views, next) {
		const keyOf = ({ project, issue }) => `${project}#${issue}`;
		const latest = new Map();

		// A new try of an issue is the same crate.
		for (const view of views.toSorted((a, b) => a.start - b.start)) {
			latest.set(keyOf(view.task), view);
		}

		const all = [...latest.values()];
		const groups = { you: all.filter((view) => NEEDS.includes(view.state)), truck: all.filter((view) => view.state === "merged" && sameDay(view.decided, ui.now)) };
		const working = all.filter(active);
		const seats = new Map();

		for (const { stage, benches } of ROOMS) {
			// ponytail: more tasks in a room than benches share the last one; add benches if the factory ever runs that many.
			working.filter((view) => (view.runs.at(-1)?.stage ?? "triage") === stage).forEach((view, i) => seats.set(view, { stage, x: benches[Math.min(i, benches.length - 1)] }));
		}

		return { keyOf, groups, working, seats, next };
	}

	const NEEDS = ["review", "needs_info", "handed_back", "failed"];

	function update(views, next) {
		const { keyOf, groups, working, seats } = places(views, next);
		const words = (view, where) => `Issue ${view.task.issue}, ${view.task.title}: ${where}`;

		for (const item of crates.values()) {
			item.seen = false;
		}

		next.forEach((item, i) => put(keyOf(item), PLACES.queue(i), { ...item, open: () => window.open(issueUrl(item), "_blank", "noreferrer"), words: `Issue ${item.issue}, ${item.title}: up next` }));

		for (const [view, { stage, x }] of seats) {
			const isBack = stage === "implement" && view.runs.at(-2)?.stage === "review";
			put(keyOf(view.task), { x: x + 5, y: 37, z: BENCH }, { ...view.task, isBack, open: () => go(view.task.id), words: words(view, NAMES[stage]) });
		}

		for (const [name, list] of Object.entries(groups)) {
			list.sort((a, b) => (a.decided ?? a.end) - (b.decided ?? b.end)).forEach((view, i) => put(keyOf(view.task), PLACES[name](i), { ...view.task, waits: name === "you", open: () => go(view.task.id), words: words(view, LABELS[view.state][0]) }));
		}

		for (const [key, item] of crates) {
			if (!item.seen) {
				item.node.remove();
				crates.delete(key);
			}
		}

		if (!frame) {
			frame = requestAnimationFrame(move);
		}

		light(working, seats, groups.you.length);
		speak(seats);
		count(views, next.length, groups);
		find(".head").replaceChildren(h("h1", {}, headline(working.length)), h("p", { class: "soft" }, today()));
		find(".doing").replaceChildren(...[...seats].map(([view, seat]) => row(view, seat.stage)));
		find(".doing").hidden = working.length === 0;
	}

	function light(working, seats, waiting) {
		const busy = new Set([...seats].filter(([view]) => view.state === "working").map(([, seat]) => seat.stage));
		const paused = new Set([...seats].filter(([view]) => view.state === "paused").map(([, seat]) => seat.stage));

		for (const { stage } of ROOMS) {
			find(`[data-room="${stage}"]`).classList.toggle("on", busy.has(stage));
			find(`[data-lamp="${stage}"]`).setAttribute("class", `lamp ${paused.has(stage) ? "paused" : busy.has(stage) ? "on" : ""}`);
		}

		find('[data-room="you"]').classList.toggle("on", waiting > 0);
		bots.forEach((bot, i) => {
			const view = [...seats].find(([, seat]) => seat.stage === bot.stage && seat.x === bot.x)?.[0];
			find(`[data-bot="${i}"]`).setAttribute("class", `bot ${view === undefined ? "" : view.state === "paused" ? "paused" : "on"}`);
		});
	}

	// One or two words over each robot; the rows under the scene say the rest.
	function speak(seats) {
		find(".says").innerHTML = [...seats].map(([view, { x }]) => {
			const act = view.runs.at(-1)?.acts.at(-1);
			const idle = act ? ui.now - act.at : 0;
			const isQuiet = idle > QUIET_MS;
			const doing = view.state === "paused" ? "Paused" : act === undefined ? "Starting" : isQuiet ? `Silent ${span(idle)}` : act.tool.startsWith("browser_") ? "Browsing" : act.tool === "Skill" ? "Learning" : verb(act)[0];
			const [cx, cy] = px(x + 39, 22, 58);
			const half = doing.length * 2.9 + 8;

			return `<g class="say ${isQuiet || view.state === "paused" ? "warn" : ""}"><path d="M${cx - half + 5} ${cy - 15}h${2 * half - 10}a5 5 0 0 1 5 5v5a5 5 0 0 1-5 5h${-(half - 8)}l-3 4-3-4h${-(half - 8)}a5 5 0 0 1-5-5v-5a5 5 0 0 1 5-5z"/><text x="${cx}" y="${cy - 3.8}" text-anchor="middle">${doing}</text></g>`;
		}).join("");
	}

	function count(views, next, { you, truck }) {
		const costs = views.flatMap((view) => view.runs).filter((run) => run.end && sameDay(run.end, ui.now));
		// The ground's edge falls to the right, so each label ends under its place instead of starting there.
		const label = (x, name, value, cls = "") => { const [e, f] = px(x, DEPTH + 14, -12); return `<g class="place ${cls}" text-anchor="end" transform="translate(${e} ${f + 16})"><text>${name}</text><text class="value" y="15">${value}</text></g>`; };

		find(".places").innerHTML = label(62, "Up next", next)
			+ ROOMS.map(({ stage, x, w }) => label(x + w / 2 + 34, NAMES[stage], `${usd(costs.filter((run) => run.stage === stage).reduce((sum, run) => sum + (run.cost ?? 0), 0))}`)).join("")
			+ label(YOU.x + 100, "Waiting for you", you.length, you.length ? "you" : "") + label(TRUCK.x + 90, "Merged today", truck.length);
	}

	const headline = (running) => (running === 0 ? "Nothing is running" : `${running} ${running === 1 ? "task" : "tasks"} running`);
	const today = () => `${new Date(ui.now).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}, ${time(ui.now)}`;

	function row(view, stage) {
		const act = view.runs.at(-1)?.acts.at(-1);
		const [doing, what] = view.state === "paused" ? ["Paused", `starts again at ${time(view.until)}`] : act ? verb(act) : ["Starting", ""];

		return h("li", {}, h("button", { type: "button", "data-key": `world-${view.task.id}`, onclick: () => go(view.task.id) },
			h("span", { class: "tag work" }, NAMES[stage]), h("span", { class: "cut" }, h("span", { class: "soft" }, `#${view.task.issue} `), view.task.title),
			h("span", { class: "cut soft" }, `${doing} `, h("code", {}, what)), h("span", { class: "num" }, money(view))));
	}

	return { el, update };
})();
