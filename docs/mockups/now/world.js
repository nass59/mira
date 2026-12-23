// Throwaway mock-up of the World: what moves on the island. Rooms are steps, crates are issues.
// Everything comes from the same events as Now (`read` in app.js), at the moment on screen: now, or earlier today.
const World = (() => {
	const { at, px, BELT, BENCH, PIECES, PLACES, RETURN, ROOMS, SIZE, TRUCK, YOU, bots } = Scene;
	const NEEDS = ["review", "needs_info", "handed_back", "failed"];
	const WRITES = new Set(["Write", "Edit"]);
	const REPLAY_MS = 40_000;
	const WHOLE = { x: -134, y: -134, w: 1040, h: 556 };
	const el = document.createElement("div");
	const still = matchMedia("(prefers-reduced-motion: reduce)");
	const ui2 = { back: null, playing: false, follow: false, room: null, followed: 0 };

	el.className = "world";
	el.innerHTML = `<header class="head"></header>
		<div class="scene panel">
			<span class="orb" aria-hidden="true"></span>
			<svg role="group" aria-label="The factory">${Scene.markup()}</svg>
			<div class="camera"><button type="button" class="whole">Whole factory</button><button type="button" class="follow" aria-pressed="false">Follow the work</button></div>
			<div class="memory"><button type="button" class="replay-day">Replay today</button>
				<div class="track"><div class="bars" aria-hidden="true"></div><input type="range" step="1000" aria-label="Moment of the day"></div>
				<button type="button" class="live-now">Live</button></div>
		</div><ul class="panel rows doing"></ul>`;

	const find = (selector) => el.querySelector(selector);
	const svg = find("svg");
	const actors = find(".actors");
	const crates = new Map();
	const written = new WeakMap();

	// Rewriting the same markup would restart its animations.
	function write(node, html) {
		if (written.get(node) !== html) {
			written.set(node, html);
			node.innerHTML = html;
		}
	}

	// --- Crates on the move ---

	const depth = ({ x, y, z }) => (x + SIZE / 2) * Scene.CY + (y + SIZE / 2) * Scene.CX + z * 0.2;
	const cabAt = { node: find("[data-fixed]"), now: { x: TRUCK.x + TRUCK.w + 10, y: TRUCK.y + 24, z: 10 } };

	// Off the bench, along the belt, onto the next place. What review sends back takes the front belt.
	function route(from, to, isBack) {
		const lane = isBack ? { y: RETURN.y - 2, z: RETURN.z } : { y: BELT.y + 2, z: BELT.z };
		const points = [from, { x: from.x, ...lane }, { x: to.x, ...lane }, to];
		const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y, p.z - points[i].z));
		const total = lengths.reduce((sum, length) => sum + length, 0);
		const full = Math.min(2200, 500 + total * 5);

		return { points, lengths, total, isBack, start: performance.now(), time: ui2.playing ? Math.min(900, full) : full };
	}

	function along({ points, lengths, total, start, time: length }, now) {
		const t = Math.min(1, Math.max(0, (now - start) / length));
		let left = (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2) * total;
		const leg = lengths.findIndex((size, i) => { if (left <= size || i === lengths.length - 1) { return true; } left -= size; return false; });
		const part = lengths[leg] === 0 ? 1 : Math.min(1, left / lengths[leg]);
		const mix = (key) => points[leg][key] + (points[leg + 1][key] - points[leg][key]) * part;

		return t === 1 ? null : { x: mix("x"), y: mix("y"), z: mix("z") };
	}

	let frame = 0;
	function move(now) {
		const moving = { there: false, back: false };

		for (const item of crates.values()) {
			if (item.path) {
				const spot = along(item.path, now);

				moving[item.path.isBack ? "back" : "there"] ||= spot !== null;
				item.now = spot ?? item.to;

				if (spot === null) {
					item.path = undefined;
					item.arrive?.();
					item.arrive = undefined;
				}
			}

			item.node.setAttribute("transform", at(item.now.x, item.now.y, item.now.z));
		}

		const order = [...crates.values(), cabAt].sort((a, b) => depth(a.now) - depth(b.now)).map((item) => item.node);

		if (order.some((node, i) => actors.children[i] !== node)) {
			actors.append(...order);
		}

		const [there, back] = el.querySelectorAll(".belt");
		there.classList.toggle("runs", moving.there);
		back.classList.toggle("runs", moving.back);
		frame = moving.there || moving.back ? requestAnimationFrame(move) : 0;
	}

	function put(key, spot, about) {
		let item = crates.get(key);

		if (item === undefined) {
			const node = document.createElementNS("http://www.w3.org/2000/svg", "g");
			node.innerHTML = Scene.crate(about.issue);
			node.setAttribute("role", "button");
			node.setAttribute("tabindex", "0");
			node.style.setProperty("--c", `var(--${short(about.project) === "atlas-shop" ? "shop" : "notes"})`);
			item = { node, now: spot, to: spot };
			press(node, () => item.open());
			crates.set(key, item);
			actors.append(node);
		} else if (["x", "y", "z"].some((axis) => item.to[axis] !== spot[axis])) {
			item.to = spot;
			item.path = still.matches ? undefined : route(item.now, spot, about.isBack);
			item.now = still.matches ? spot : item.now;
			item.arrive = about.isMerged && !item.isMerged ? () => celebrate(spot) : undefined;
		}

		item.open = about.open;
		item.seen = true;
		item.isMerged = about.isMerged;
		item.node.setAttribute("class", ["crate", about.waits && "waits", about.isOpen && "is-open", about.seal].filter(Boolean).join(" "));
		item.node.setAttribute("aria-label", about.words);
		item.node.dataset.key = `crate-${key}`;
		[...item.node.querySelector(".built").children].forEach((piece, i) => piece.classList.toggle("in", i < (about.pieces ?? 0)));
	}

	function press(node, act) {
		node.addEventListener("click", act);
		node.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); act(); } });
	}

	function celebrate({ x, y, z }) {
		const [cx, cy] = px(x + 11, y + 11, z + 22);

		find(".party").innerHTML = Array.from({ length: 22 }, (_, i) => {
			const angle = (i / 22) * 2 * Math.PI;
			const reach = 26 + (i % 4) * 11;

			return `<rect x="${cx}" y="${cy}" width="3.4" height="2.2" style="--tx:${(Math.cos(angle) * reach).toFixed(1)}px;--ty:${(Math.sin(angle) * reach * 0.6 - 26).toFixed(1)}px;fill:var(--${["ok", "gold", "shop", "notes"][i % 4]})"/>`;
		}).join("");
	}

	// --- What stands where ---

	function placesOf(views) {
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

		return { keyOf, groups, working, seats };
	}

	// A crate gets a piece each time its agent writes or edits a file, and carries the result of its latest checks.
	function contentOf(view, stage) {
		const checks = view.runs.findLast((run) => run.checks)?.checks;

		return {
			isOpen: stage === "triage" || stage === "implement",
			pieces: Math.min(PIECES, view.runs.flatMap((run) => run.acts).filter((act) => WRITES.has(act.tool)).length),
			seal: checks === undefined || stage === "implement" ? "" : checks.every((check) => check.ok) ? "sealed-ok" : "sealed-bad",
		};
	}

	function update() {
		const real = ui.now;

		ui.now = ui2.back ?? real;

		try {
			draw(real);
		} finally {
			ui.now = real;
		}
	}

	function draw(real) {
		const isShown = ({ project }) => ui.project === null || project === ui.project;
		const views = tasks.map(read).filter((view) => view.start !== undefined && isShown(view.task));
		const next = upNext();
		const { keyOf, groups, working, seats } = placesOf(views);
		const words = (view, where) => `Issue ${view.task.issue}, ${view.task.title}: ${where}`;

		for (const item of crates.values()) {
			item.seen = false;
		}

		next.forEach((item, i) => put(keyOf(item), PLACES.queue(i), { ...item, open: () => window.open(issueUrl(item), "_blank", "noreferrer"), words: `Issue ${item.issue}, ${item.title}: up next` }));

		for (const [view, { stage, x }] of seats) {
			const isBack = stage === "implement" && view.runs.at(-2)?.stage === "review";
			put(keyOf(view.task), { x: x + 5, y: 37, z: BENCH }, { ...view.task, ...contentOf(view, stage), isBack, open: () => go(view.task.id), words: words(view, NAMES[stage]) });
		}

		for (const [name, list] of Object.entries(groups)) {
			list.sort((a, b) => (a.decided ?? a.end) - (b.decided ?? b.end)).forEach((view, i) => put(keyOf(view.task), PLACES[name](i), { ...view.task, ...contentOf(view), waits: name === "you", isMerged: name === "truck", open: () => go(view.task.id), words: words(view, LABELS[view.state][0]) }));
		}

		for (const [key, item] of crates) {
			if (!item.seen) {
				item.node.remove();
				crates.delete(key);
			}
		}

		frame ||= requestAnimationFrame(move);
		sky();
		light(seats, groups.you.length);
		speak(seats);
		boards(views, seats);
		count(views, next.length, groups);
		memory(real);
		follow(seats);
		write(find(".head"), `<h1>${ui2.back === null ? headline(working.length) : `${ui2.playing ? "Replaying" : "Back at"} ${time(ui.now)}`}</h1><p class="soft">${ui2.back === null ? today() : headline(working.length)}</p>`);
		find(".doing").replaceChildren(...[...seats].map(([view, seat]) => row(view, seat.stage)));
		find(".doing").hidden = working.length === 0;
	}

	// --- Light, words and numbers ---

	function sky() {
		const hour = (ui.now - new Date(ui.now).setHours(0, 0, 0, 0)) / 3_600_000;
		const name = hour < 7.5 || hour >= 18.2 ? "night" : hour < 9 ? "dawn" : hour >= 16.7 ? "dusk" : "day";
		// The sun crosses from 7:30 to 18:10, the moon the rest of the time.
		const part = name === "night" ? ((hour + 24 - 18.2) % 24) / 13.3 : (hour - 7.5) / 10.7;
		const orb = find(".orb");

		find(".scene").dataset.sky = name;
		orb.style.left = `${6 + part * 86}%`;
		orb.style.top = `${26 - Math.sin(part * Math.PI) * 20}%`;
	}

	function light(seats, waiting) {
		const list = [...seats];

		for (const { stage } of ROOMS) {
			const here = list.filter(([, seat]) => seat.stage === stage).map(([view]) => view.state);
			const isBusy = here.includes("working");

			find(`[data-room="${stage}"]`).classList.toggle("on", isBusy);
			find(`[data-dim="${stage}"]`).classList.toggle("on", here.length > 0);
			find(`[data-lamp="${stage}"]`).setAttribute("class", `lamp ${isBusy ? "on" : here.length > 0 ? "paused" : ""}`);
		}

		find('[data-room="you"]').classList.toggle("on", waiting > 0);
		find(".smoke").classList.toggle("on", list.some(([view]) => view.state === "working"));

		bots.forEach((bot, i) => {
			const view = list.find(([, seat]) => seat.stage === bot.stage && seat.x === bot.x)?.[0];
			const state = view === undefined ? "" : view.state === "paused" ? "paused" : isQuiet(view) ? "quiet" : "on";
			const skills = view === undefined ? [] : [...(view.runs.at(-1)?.skills ?? [])];

			find(`[data-bot="${i}"]`).setAttribute("class", `bot ${state}`);
			find(`[data-desk="${i}"]`).setAttribute("class", `desk ${state}`);
			write(find(`[data-desk="${i}"] .books`), Scene.books(bot.x, skills));

			if (bot.stage === "review") {
				find(`[data-beam="${bot.x}"]`).classList.toggle("on", state === "on");
			}
		});
	}

	function isQuiet(view) {
		const act = view.runs.at(-1)?.acts.at(-1);

		return act !== undefined && ui.now - act.at > QUIET_MS;
	}

	// One or two words over each robot; the boards and the rows say the rest.
	function speak(seats) {
		write(find(".says"), [...seats].map(([view, { x }]) => {
			const act = view.runs.at(-1)?.acts.at(-1);
			const doing = view.state === "paused" ? "Paused" : act === undefined ? "Starting" : isQuiet(view) ? `Silent ${span(ui.now - act.at)}` : act.tool.startsWith("browser_") ? "Browsing" : act.tool === "Skill" ? "Learning" : verb(act)[0];
			const [tx, ty] = px(x + 39, 22, 54);
			const [cx, cy] = [0, -2];
			const half = doing.length * 2.9 + 8;

			return `<g transform="translate(${tx} ${ty})"><g class="say ${isQuiet(view) || view.state === "paused" ? "warn" : ""}"><path d="M${cx - half + 5} ${cy - 15}h${2 * half - 10}a5 5 0 0 1 5 5v5a5 5 0 0 1-5 5h${-(half - 8)}l-3 4-3-4h${-(half - 8)}a5 5 0 0 1-5-5v-5a5 5 0 0 1 5-5z"/><text x="${cx}" y="${cy - 3.8}" text-anchor="middle">${doing}</text></g></g>`;
		}).join(""));
	}

	// The boards on the walls: what triage and review last said, and what is being done in implement. Read them up close.
	function boards(views, seats) {
		const runs = views.flatMap((view) => view.runs.map((run) => ({ ...run, issue: view.task.issue })));
		const said = (stage) => runs.filter((run) => run.stage === stage && run.said).sort((a, b) => a.end - b.end).at(-1);
		const acts = [...seats].filter(([, seat]) => seat.stage === "implement").flatMap(([view]) => view.runs.at(-1).acts.map((act) => ({ ...act, issue: view.task.issue }))).sort((a, b) => a.at - b.at).slice(-5);
		const [triage, implement, review] = ROOMS;
		const words = (run) => (run === undefined ? [] : [`#${run.issue}`, run.said]);

		write(find('[data-pane="triage"]'), Scene.pane(triage.x + 71, 56.5, 3.7, 20, 7, words(said("triage"))));
		write(find('[data-pane="implement"]'), Scene.pane(implement.x + 98, 53, 4, 28, 5, acts.map((act) => { const [doing, what] = verb(act); return `#${act.issue} ${act.tool.startsWith("browser_") ? "Browsing" : doing} ${what.replace(/\S*\/(?=\S)/g, "")}`.slice(0, 26); })));
		write(find('[data-pane="review"]'), Scene.pane(review.x + 63, 55, 4, 22, 6, words(said("review"))));
	}

	const ZOOMS = { queue: { x: 50, y: 70, w: 230 }, you: { x: YOU.x + 60, y: 80, w: 280 }, truck: { x: TRUCK.x + 62, y: 80, w: 280 }, ...Object.fromEntries(ROOMS.map(({ stage, x, w }) => [stage, { x: x + w / 2, y: 36, w: w * 1.15 + 60 }])) };

	// Each place's name is a button that brings the camera there.
	const labels = (() => {
		const make = (name, x, text) => {
			// The ground's edge falls to the right, so each label ends under its place instead of starting there.
			const [e, f] = px(x, Scene.EDGE, -26);
			const node = document.createElementNS("http://www.w3.org/2000/svg", "g");

			node.innerHTML = `<g class="sign-post"><rect x="${-text.length * 6.3 - 6}" y="-12" width="${text.length * 6.3 + 12}" height="32" rx="6"/><text>${text}</text><text class="value" y="15"></text></g>`;
			node.setAttribute("transform", `translate(${e} ${f + 15})`);
			node.setAttribute("text-anchor", "end");
			node.setAttribute("tabindex", "0");
			node.setAttribute("role", "button");
			press(node, () => look(ui2.room === name ? null : name));
			find(".places").append(node);

			return [name, { node, text }];
		};

		return new Map([make("queue", 74, "Up next"), ...ROOMS.map(({ stage, x, w }) => make(stage, x + w / 2 + 44, NAMES[stage])), make("you", YOU.x + 112, "Waiting for you"), make("truck", TRUCK.x + 100, "Merged today")]);
	})();

	function count(views, next, { you, truck }) {
		const costs = views.flatMap((view) => view.runs).filter((run) => run.end && sameDay(run.end, ui.now));
		const costAt = (stage) => costs.filter((run) => run.stage === stage).reduce((sum, run) => sum + (run.cost ?? 0), 0);
		const values = { queue: next, you: you.length, truck: truck.length, ...Object.fromEntries(ROOMS.map(({ stage }) => [stage, usd(costAt(stage))])) };

		for (const [name, { node, text }] of labels) {
			node.querySelector(".value").textContent = values[name];
			node.setAttribute("aria-label", `${text}, ${values[name]}. Look closer`);
			node.setAttribute("class", `place ${name === "you" && you.length > 0 ? "you" : ""}`);
		}

		for (const { stage, x, w } of ROOMS) {
			write(find(`[data-coins="${stage}"]`), Scene.coins(x + w / 2, costAt(stage)));
		}
	}

	// --- The camera ---

	const camera = { now: { ...WHOLE }, frame: 0 };
	function look(room, isFollowing = false) {
		ui2.room = room;
		ui2.follow = isFollowing;
		find(".whole").hidden = room === null;
		find(".follow").setAttribute("aria-pressed", String(isFollowing));
		camera.frame ||= requestAnimationFrame(glide);
	}

	function aim() {
		if (ui2.room === null) {
			return WHOLE;
		}

		const { x, y, w } = ZOOMS[ui2.room];
		const { clientWidth, clientHeight } = svg;
		const [cx, cy] = px(x, y, 34);
		const height = w * (clientHeight / clientWidth || 0.5);
		// Tall enough for the walls and the robots' words.
		const scale = Math.max(1, 190 / height);

		return { x: cx - (w * scale) / 2, y: cy - (height * scale) / 2, w: w * scale, h: height * scale };
	}

	function glide() {
		const to = aim();
		const speed = still.matches ? 1 : 0.11;
		let isNear = true;

		for (const key of ["x", "y", "w", "h"]) {
			camera.now[key] += (to[key] - camera.now[key]) * speed;
			isNear &&= Math.abs(to[key] - camera.now[key]) < 0.2;
		}

		const { x, y, w, h: height } = isNear ? to : camera.now;
		svg.setAttribute("viewBox", `${x} ${y} ${w} ${height}`);
		// Words keep about their size on screen, however close the camera or small the window.
		const size = 0.98 / Math.min(svg.clientWidth / w, svg.clientHeight / height);
		svg.style.setProperty("--say", Math.min(1.15, size * 1.15) || 1);
		svg.style.setProperty("--label", Math.min(1.35, size) || 1);
		camera.frame = isNear ? 0 : requestAnimationFrame(glide);
	}

	// Goes where something last happened, and stays there long enough to look.
	function follow(seats) {
		if (!ui2.follow || performance.now() - ui2.followed < 3_500) {
			return;
		}

		const latest = [...seats].map(([view, { stage }]) => ({ stage, at: view.runs.at(-1)?.acts.at(-1)?.at ?? view.start })).sort((a, b) => b.at - a.at)[0];
		const room = latest?.stage ?? null;

		if (room !== ui2.room) {
			ui2.followed = performance.now();
			look(room, true);
		}
	}

	// --- The memory: any moment of today, from the same logs ---

	const range = find("input");
	const dayStart = (real) => Math.min(...tasks.map((task) => ms(task.events[0].ts)).filter((start) => sameDay(start, real))) - 60_000;

	function memory(real) {
		const from = dayStart(real);
		const share = (moment) => `${(((moment - from) / (real - from)) * 100).toFixed(2)}%`;
		const lanes = [];
		const isKnown = (task) => ms(task.events[0].ts) <= real && (ui.project === null || task.project === ui.project);
		const bars = tasks.filter(isKnown).map((task) => {
			const start = ms(task.events[0].ts);
			const end = Math.min(real, ms(task.events.find((event) => event.type === "delivery.finished")?.ts ?? "") || real);
			const free = lanes.findIndex((until) => until < start);
			const lane = free === -1 ? lanes.length : free;
			const merge = task.events.find((event) => event.type === "gate.decided" && ms(event.ts) <= real);

			lanes[lane] = end;

			return `<i class="${short(task.project)}" style="left:${share(start)};width:max(3px,calc(${share(end)} - ${share(start)}));top:${lane * 7}px"></i>${merge ? `<b style="left:${share(ms(merge.ts))}"></b>` : ""}`;
		});

		write(find(".bars"), bars.join(""));
		Object.assign(range, { min: from, max: real });
		range.value = ui.now;
		range.setAttribute("aria-valuetext", time(ui.now));
		find(".live-now").classList.toggle("on", ui2.back === null);
		find(".live-now").setAttribute("aria-pressed", String(ui2.back === null));
		find(".replay-day").textContent = ui2.playing ? "Pause" : ui2.back === null ? "Replay today" : "Play on";
		el.classList.toggle("past", ui2.back !== null);
	}

	function goTo(moment) {
		ui2.back = moment >= ui.now - 2_000 ? null : moment;
		ui2.playing &&= ui2.back !== null;
		update();
	}

	range.addEventListener("input", () => { ui2.playing = false; goTo(Number(range.value)); });
	find(".live-now").addEventListener("click", () => goTo(ui.now));
	find(".replay-day").addEventListener("click", () => {
		ui2.playing = !ui2.playing;
		goTo(ui2.back ?? dayStart(ui.now));
	});
	find(".whole").addEventListener("click", () => look(null));
	find(".follow").addEventListener("click", () => { ui2.followed = 0; look(ui2.room, !ui2.follow); update(); });
	// Before app.js closes a task on the same key.
	document.addEventListener("keydown", (event) => { if (event.key === "Escape" && ui.task === null && ui2.room !== null) { look(null); } }, true);

	for (const room of [...ROOMS.map(({ stage }) => stage), "you"]) {
		find(`[data-room="${room}"]`).addEventListener("click", () => look(room));
	}

	// The whole day in about 40 seconds, without the hours when nothing ran.
	const busyMs = tasks.reduce((sum, task) => sum + ms(task.events.findLast((event) => event.type !== "gate.decided").ts) - ms(task.events[0].ts), 0);
	setInterval(() => {
		if (!ui2.playing || el.parentNode === null) {
			return;
		}

		const isIdle = !tasks.some((task) => ms(task.events[0].ts) <= ui2.back && ui2.back < ms(task.events.findLast((event) => event.type !== "gate.decided").ts));
		const next = Math.min(...all.filter((moment) => moment > ui2.back));
		const step = (busyMs / REPLAY_MS) * 100;

		goTo(isIdle && next - ui2.back > 20_000 && next < ui.now ? next - 20_000 : ui2.back + step);
	}, 100);

	const headline = (running) => (running === 0 ? "Nothing is running" : `${running} ${running === 1 ? "task" : "tasks"} running`);
	const today = () => `${new Date(ui.now).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}, ${time(ui.now)}`;

	function row(view, stage) {
		const act = view.runs.at(-1)?.acts.at(-1);
		const [doing, what] = view.state === "paused" ? ["Paused", `starts again at ${time(view.until)}`] : act ? verb(act) : ["Starting", ""];

		return h("li", {}, h("button", { type: "button", "data-key": `world-${view.task.id}`, onclick: () => go(view.task.id) },
			h("span", { class: "tag work" }, NAMES[stage]), h("span", { class: "cut" }, h("span", { class: "soft" }, `#${view.task.issue} `), view.task.title),
			h("span", { class: "cut soft" }, `${doing} `, h("code", {}, what)), h("span", { class: "num" }, money(view))));
	}

	look(null);
	new ResizeObserver(() => { camera.frame ||= requestAnimationFrame(glide); }).observe(svg);

	return { el, update, look, state: ui2 };
})();
