// Throwaway mock-up of the World: how the factory looks. An island with one production line, drawn once as SVG.
// `world.js` moves the crates and robots on it.
const Scene = (() => {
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
	const EDGE = DEPTH + 46;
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

		return tint("earth", box(-14, -8, -26, 966, EDGE + 8, 14)) + tint("grass", box(-14, -8, -12, 966, EDGE + 8, 6))
			+ tint("path", poly("f", [-14, 20, -6], [left, 20, -6], [left, 134, -6], [-14, 134, -6]), poly("f", [END, 14, -6], [952, 14, -6], [952, 156, -6], [END, 156, -6]))
			+ line("road", [TRUCK.x - 14, 128, -6], [948, 128, -6])
			+ tint("metal", drum(214, -16, 60, 8, 58), drum(214, -16, 116, 9.5, 5)) + `<g class="smoke">${[0, 1, 2].map(() => dot("puff", 214, -16, 124, 6)).join("")}</g>`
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
				+ tint("paper", wallPane("f", x + 68, 27, 46, 35)) + `<g data-pane="triage"></g>`,
			implement: () => tint("board", wallPane("f", x + 12, 28, 62, 34)) + Array.from({ length: 24 }, (_, i) => dot("peg", x + 18 + (i % 8) * 7, 0, 34 + Math.floor(i / 8) * 11, 0.7)).join("")
				+ tint("metal", wallPane("f", x + 20, 38, 3, 19) + wallPane("f", x + 16.5, 53, 10, 5) + wallPane("f", x + 34, 36, 3, 14) + wallPane("f", x + 32.5, 48, 6, 9) + wallPane("f", x + 48, 36, 18, 3) + wallPane("f", x + 50, 40, 4, 16))
				+ tint("sign", wallPane("f", x + 92, 26, 76, 36)) + wallPane("glass", x + 95, 29, 70, 30) + `<g data-pane="implement"></g>`,
			review: () => tint("paper", wallPane("f", x + 12, 28, 38, 34)) + [0, 1, 2, 3].map((i) => line("tick", [x + 16, 0, 54 - i * 7], [x + 18, 0, 52 - i * 7], [x + 21, 0, 57 - i * 7]) + line("rule", [x + 25, 0, 54 - i * 7], [x + 44 - (i % 2) * 5, 0, 54 - i * 7])).join("")
				+ tint("sign", wallPane("f", x + 57, 26, 63, 38)) + wallPane("glass", x + 60, 29, 57, 32) + `<g data-pane="review"></g>`,
			pr: () => tint("metal", box(x + 20, 0, 40, 46, 7, 2)) + tint("wood", box(x + 24, 0, 42, 12, 6, 9) + box(x + 38, 0, 42, 10, 6, 13)) + tint("sign", box(x + 51, 0, 42, 11, 6, 7)),
		};

		return sign + things[stage]();
	}

	function bench(stage, x) {
		const legs = [[x + 2, 34], [x + 53, 34], [x + 2, 60], [x + 53, 60]].map(([lx, ly]) => box(lx, ly, 0, 3, 3, BENCH - 3)).join("");
		const tools = {
			// A lamp over the desk, a screen, a frame that lights what is under it, a roll of tape.
			triage: tint("metal", drum(x + 46, 56, BENCH, 3.4, 1.4) + line("arm", [x + 46, 56, BENCH + 1], [x + 46, 56, BENCH + 17], [x + 38, 56, BENCH + 21])) + tint("sign", drum(x + 37, 56, BENCH + 18, 4, 3)),
			implement: tint("metal", box(x + 34, 51, BENCH, 12, 6, 1.4)) + tint("sign", box(x + 31, 53, BENCH + 4, 18, 2.4, 12)) + wallPane("screen", x + 32.4, BENCH + 5.4, 15.2, 9.2, 55.4),
			review: "",
			pr: tint("wood", drum(x + 40, 54, BENCH, 5, 4)) + tint("paper", drum(x + 40, 54, BENCH + 4, 2, 0.4)),
		};

		// The hands lie on the bench, behind what stands at its front.
		const hands = `<g class="hands">${line("arm-line", [x + 31, 25, 22], [x + 31, 38, BENCH + 2])}${line("arm-line", [x + 47, 25, 22], [x + 45, 38, BENCH + 2])}${dot("hand left", x + 31, 39, BENCH + 2, 2.3)}${dot("hand right", x + 45, 39, BENCH + 2, 2.3)}</g>`;

		return tint("metal", legs) + tint("wood", box(x, 32, BENCH - 3, 58, 32, 3)) + hands + `<g class="books"></g>` + tools[stage];
	}

	const arch = (x) => tint("metal", box(x + 1, 58, BENCH, 3, 3, 26) + box(x + 29, 58, BENCH, 3, 3, 26) + box(x + 1, 58, BENCH + 26, 31, 3, 3));

	function belt({ y, d, z }, from, to, chevron, mark) {
		const rollers = [];

		for (let x = from + 8; x < to; x += 8) {
			rollers.push(line("roller", [x, y + 2, z], [x, y + d - 2, z]));
		}

		const marks = [];

		for (let x = from + (chevron > 0 ? 20 : 80); x < to - (chevron > 0 ? 72 : 10); x += 62) {
			marks.push(line(mark, [x, y + d / 2 - 4, z], [x + 5 * chevron, y + d / 2, z], [x, y + d / 2 + 4, z]));
		}

		const feet = [];

		for (let x = from + 6; x < to; x += 60) {
			feet.push(box(x, y + d - 4, 0, 4, 3, z - 4));
		}

		return `<g class="belt" style="--dx:${(62 * chevron * CX).toFixed(2)}px;--dy:${(62 * chevron * SX).toFixed(2)}px">${tint("metal", feet.join(""))}${tint("belt", box(from, y, z - 4, to - from, d, 4))}${rollers.join("")}<g class="marks">${marks.join("")}</g></g>`;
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
	const sash = (z) => { const y = -z * CZ; return `<path class="sash" d="M-8.5 ${y}A8.5 4.63 0 0 0 8.5 ${y}"/>`; };
	const robot = () => tint("bot", drum(0, 0, 0, 8.5, 26)) + sash(9) + sash(12)
		+ `<g class="head">${tint("bot", box(-8, -7, 29, 16, 14, 13))}${wallPane("face", -6.4, 31.5, 12.8, 8, 7)}${dot("eye", -2.8, 7, 35.6, 1.5)}${dot("eye", 3, 7, 35.6, 1.5)}${line("arm", [0, 0, 42], [0, 0, 48])}${dot("tip", 0, 0, 49, 1.8)}</g>`;

	const SIZE = 22;
	const PIECES = 6;
	const crate = (issue) => `<g class="flag">${line("pole", [4, 4, 18], [4, 4, 42])}${poly("cloth", [4, 4, 42], [18, 4, 38], [4, 4, 33])}</g>`
		+ box(0, 0, 0, SIZE, SIZE, 18)
		+ `<g class="open-top">${poly("inside", [2, 2, 18], [SIZE - 2, 2, 18], [SIZE - 2, SIZE - 2, 18], [2, SIZE - 2, 18])}<g class="built">${Array.from({ length: PIECES }, (_, i) => `<g>${tint(["paper", "piece", "wood"][i % 3], box(3 + (i % 3) * 5.6, 4 + Math.floor(i / 3) * 7.5, 15, 4.8, 6, 6 + ((i * 2) % 5)))}</g>`).join("")}</g>${poly("t", [0, SIZE - 2, 18], [SIZE, SIZE - 2, 18], [SIZE, SIZE, 18], [0, SIZE, 18])}</g>`
		+ poly("tape", [8, 0, 18], [14, 0, 18], [14, SIZE, 18], [8, SIZE, 18])
		+ line("seam", [0, SIZE, 13.5], [SIZE, SIZE, 13.5]) + line("seam", [SIZE, SIZE, 13.5], [SIZE, 0, 13.5])
		+ `<g class="seal">${dot("seal-disc", SIZE, 11, 7, 4)}<g transform="${at(SIZE, 11, 7)}"><path class="seal-mark yes" d="M-2 .1L-.6 1.7L2.1-1.6"/><path class="seal-mark no" d="M-1.6-1.6L1.6 1.6M1.6-1.6L-1.6 1.6"/></g></g>`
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

	const at = (x, y, z) => `translate(${pt(x, y, z)})`;

	const cone = (x, y, z, r, h) => { const [cx, low] = px(x, y, z); return `<path class="f" d="M${cx - r} ${low}L${cx} ${low - h * CZ}L${cx + r} ${low}A${r} ${r * 0.545} 0 0 1 ${cx - r} ${low}Z"/><path class="shade" d="M${cx} ${low - h * CZ}L${cx + r} ${low}A${r} ${r * 0.545} 0 0 1 ${cx + r * 0.1} ${low + r * 0.54}Z"/>`; };
	const tree = (x, y, size = 1) => tint("wood", drum(x, y, -6, 2.2 * size, 8 * size)) + tint("leaf", cone(x, y, 1 * size, 11 * size, 20 * size) + cone(x, y, 10 * size, 9 * size, 18 * size) + cone(x, y, 19 * size, 6.5 * size, 16 * size));
	const lamppost = (x, y) => { const [cx, cy] = px(x, y, 34); return `<circle class="halo" cx="${cx}" cy="${cy}" r="42"/>${tint("metal", drum(x, y, -6, 1.3, 40))}${tint("glow", drum(x, y, 32, 3.4, 5))}`; };

	// Night: rooms without work go dark, the others keep a warm light.
	const dusk = () => ROOMS.map(({ stage, x, w }) => {
		const [cx, cy] = px(x + w / 2, 40, 20);

		return `<g data-dim="${stage}"><path class="dark" d="M${[[x, 0, WALL], [x + w, 0, WALL], [x + w, 0, 0], [x + w, 94, 0], [x, 94, 0], [x, 0, 0]].map((p) => pt(...p)).join("L")}Z"/><ellipse class="pool" cx="${cx}" cy="${cy}" rx="${w * 0.62}" ry="${w * 0.3 + 26}"/></g>`;
	}).join("");

	// $0.50 a coin, $5 a pile.
	const COIN = 0.5;
	function coins(x, amount) {
		const count = Math.min(60, Math.round(amount / COIN));
		const piles = Math.ceil(count / 10);

		return Array.from({ length: count }, (_, i) => {
			const pile = Math.floor(i / 10);

			return `<g class="${i === count - 1 ? "coin new" : "coin"}">${tint("gold", drum(x + (pile - (piles - 1) / 2) * 15, DEPTH + 22, -6 + (i % 10) * 2.1, 6, 2))}</g>`;
		}).join("");
	}

	// Skills lie on the bench as books, named on their spines.
	const books = (x, skills) => skills.slice(0, 5).map((skill, i) => tint(["sign", "ok", "bad", "work", "metal"][i % 5], box(x + 46, 35, BENCH + i * 3, 12, 12, 2.8)) + paint("spine", x + 47, 47, BENCH + i * 3 + 0.6, clean(skill.slice(0, 9)))).join("");

	function pane(x, z, size, chars, rows, lines) {
		return lines.flatMap((text) => wrap(text, chars)).slice(0, rows).map((text, i) => paint("pane-text", x, 0, z - i * size * 1.32, clean(text), `font-size="${size}"`)).join("");
	}

	const clean = (text) => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);

	function wrap(text, chars) {
		const rows = [""];

		for (const word of text.split(" ")) {
			const fit = word.length > chars ? `…${word.slice(1 - chars)}` : word;
			const joined = `${rows.at(-1)} ${fit}`.trim();

			if (joined.length <= chars) {
				rows[rows.length - 1] = joined;
			} else {
				rows.push(fit);
			}
		}

		return rows;
	}

	const beam = (x) => `<g class="beam" data-beam="${x}">${poly("sheet", [x + 4, 59.5, BENCH], [x + 29, 59.5, BENCH], [x + 29, 59.5, BENCH + 26], [x + 4, 59.5, BENCH + 26])}<g class="sweep">${line("ray", [x + 4, 59.5, BENCH + 25], [x + 29, 59.5, BENCH + 25])}</g></g>`;

	const bots = ROOMS.flatMap(({ stage, benches }) => benches.map((x) => ({ stage, x })));
	const markup = () => `<defs>
			<radialGradient id="pool"><stop offset="0" stop-color="#ffd48a" stop-opacity=".34"/><stop offset="1" stop-color="#ffd48a" stop-opacity="0"/></radialGradient>
			<radialGradient id="halo"><stop offset="0" stop-color="#ffdf9e" stop-opacity=".6"/><stop offset="1" stop-color="#ffdf9e" stop-opacity="0"/></radialGradient>
		</defs>
		${building()}${yard()}${tree(-2, 6, 0.8)}${tree(936, 4)}
		${bots.map((bot, i) => `<g class="bot" data-bot="${i}" transform="${at(bot.x + 39, 22, 0)}">${robot()}</g>`).join("")}
		${bots.map((bot, i) => `<g class="desk" data-desk="${i}">${bench(bot.stage, bot.x)}</g>`).join("")}
		<g class="night">${dusk()}</g>
		${belt(BELT, 84, YOU.x - 4, 1, "chevron")}${belt(RETURN, 262, 520, -1, "chevron back-mark")}
		<g class="actors"><g data-fixed="cab">${cab()}</g></g>
		<g class="arches">${ROOMS[2].benches.map((x) => beam(x) + arch(x)).join("")}</g>
		${ROOMS.map(({ stage }) => `<g class="coins" data-coins="${stage}"></g>`).join("")}
		${tree(18, 176)}${tree(44, 196, 0.8)}${lamppost(92, 200)}${lamppost(690, 200)}${tree(724, 196, 0.9)}${tree(906, 192)}${tree(934, 178, 0.75)}
		<g class="party"></g><g class="says"></g><g class="places"></g>`;

	return { at, books, bots, coins, crate, markup, pane, px, BENCH, BELT, EDGE, PIECES, PLACES, RETURN, ROOMS, SIZE, TRUCK, YOU, CX, CY };
})();
