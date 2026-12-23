// Throwaway mock-up: it replays factory events from data.js, so the screen can be judged at any moment of a day.
// Everything on screen is computed from the events up to `now`, the way the real app will do it.
const { tasks, queue, caps } = window.MOCK;
const STAGES = ["triage", "implement", "review", "pr"];
const NAMES = { triage: "Triage", implement: "Implement", review: "Review", pr: "Pull request" };
const QUIET_MS = 5 * 60_000;
const ms = (ts) => Date.parse(ts);
const all = tasks.flatMap((task) => task.events.map((event) => ms(event.ts)));
const first = Math.min(...all) - 60_000;
const last = Math.max(...all) + 5 * 60_000;
const ui = { now: ms(window.MOCK.startAt), project: null, task: null, playing: false, open: new Set(), screen: location.hash === "#world" ? "world" : "now" };

const byId = (id) => document.getElementById(id);
const time = (at) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const usd = (n) => `$${n.toFixed(2)}`;
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

function span(duration) {
	const s = Math.max(0, Math.round(duration / 1000));

	return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}

// Text only ever goes in as text: ticket and agent words are untrusted.
function h(tag, props = {}, ...children) {
	const node = document.createElement(tag);

	for (const [key, value] of Object.entries(props)) {
		if (key.startsWith("on")) {
			node.addEventListener(key.slice(2), value);
		} else if (value !== undefined && value !== false) {
			node.setAttribute(key, value === true ? "" : value);
		}
	}

	node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));

	return node;
}

const link = (href, text) => h("a", { href, target: "_blank", rel: "noreferrer" }, text);
const issueUrl = (task) => `https://github.com/${task.project}/issues/${task.issue}`;
const prUrl = (task, number) => `https://github.com/${task.project}/pull/${number}`;
const short = (project) => project.split("/")[1];

function read(task) {
	const events = task.events.filter((event) => ms(event.ts) <= ui.now);
	const runs = [];
	const view = { task, runs, events, state: "none" };

	for (const event of events) {
		const run = runs.at(-1);
		const at = ms(event.ts);

		if (event.type === "delivery.started") {
			Object.assign(view, { state: "working", start: at });
		} else if (event.type === "run.started") {
			runs.push({ stage: event.stage, start: at, model: event.model, skills: new Set(event.skills), acts: [] });
			view.state = "working";
		} else if (event.type === "run.activity") {
			run.acts.push({ at, tool: event.tool, what: event.summary });

			if (event.tool === "Skill") {
				run.skills.add(event.summary);
			}
		} else if (event.type === "checks.finished") {
			run.checks = event.checks;
		} else if (event.type === "run.finished") {
			Object.assign(run, { end: at, cost: event.costUsd, next: event.next, said: event.summary, failure: event.failure });
		} else if (event.type === "delivery.paused") {
			Object.assign(view, { state: "paused", until: ms(event.until) });
		} else if (event.type === "pr.opened") {
			view.pr = event.number;
		} else if (event.type === "delivery.finished") {
			Object.assign(view, { state: event.outcome === "done" ? "review" : event.outcome, end: at });
		} else if (event.type === "gate.decided") {
			Object.assign(view, { state: event.decision === "approved" ? "merged" : "closed", decided: at });
		}
	}

	view.cost = runs.reduce((sum, run) => sum + (run.cost ?? 0), 0);
	view.unknown = view.end !== undefined && runs.some((run) => run.cost === undefined);

	return view;
}

const LABELS = {
	working: ["Working", "work"], paused: ["Paused", "you"], review: ["PR to review", "you"], needs_info: ["Needs an answer", "you"],
	handed_back: ["Handed back", "you"], failed: ["Failed", "bad"], stopped: ["Stopped", "bad"], merged: ["Merged", "ok"], closed: ["Closed", "bad"],
};
const tag = (view) => h("span", { class: `tag ${LABELS[view.state][1]}` }, LABELS[view.state][0]);
const active = (view) => view.state === "working" || view.state === "paused";

function verb({ tool, what }) {
	const verbs = { Bash: "Running", Write: "Writing", Edit: "Editing", Read: "Reading", Skill: "Opening skill", ToolSearch: "Looking for a tool" };

	return tool.startsWith("browser_") ? ["In the browser", tool.slice(8).replaceAll("_", " ") + (what ? ` ${what}` : "")] : [verbs[tool] ?? tool, what ?? ""];
}

function line(view) {
	const current = active(view) ? view.runs.at(-1) : undefined;
	const rounds = view.runs.filter((run) => run.stage === "review" && run.next === "implement").length;
	const furthest = Math.max(-1, ...view.runs.map((run) => STAGES.indexOf(run.stage)));
	const at = current ? STAGES.indexOf(current.stage) : furthest;
	const stations = STAGES.map((stage, index) => {
		const runs = view.runs.filter((run) => run.stage === stage);
		const live = current?.stage === stage && current.end === undefined;
		const cost = runs.reduce((sum, run) => sum + (run.cost ?? 0), 0);
		const spent = runs.reduce((sum, run) => sum + ((run.end ?? view.end ?? ui.now) - run.start), 0);
		const broken = !active(view) && index === furthest && ["handed_back", "failed", "stopped"].includes(view.state);
		const state = live ? "current" : runs.length === 0 ? "todo" : broken ? "bad" : index > at ? "again" : "done";
		const words = { current: "working now", todo: "not started", bad: "ended here", again: "will run again", done: "done" };
		const dot = h("span", { class: "dot", "aria-hidden": "true" }, { current: String(index + 1), todo: String(index + 1), bad: "!", again: "↻", done: "✓" }[state]);

		if (live) {
			dot.style.animationDelay = `-${performance.now() % 1600}ms`;
		}

		return h("li", { class: `station ${state} ${index <= at ? "reached" : ""}` }, dot,
			h("span", { class: "name" }, NAMES[stage]),
			h("small", {}, state === "todo" ? "not started" : state === "again" ? "runs again" : `${span(spent)}${cost ? ` · ${usd(cost)}` : ""}`),
			h("span", { class: "sr" }, words[state]));
	});
	const back = document.createElement("li");

	if (rounds > 0) {
		back.className = "back";
		const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
		svg.setAttribute("viewBox", "0 0 100 22");
		svg.setAttribute("preserveAspectRatio", "none");
		svg.setAttribute("aria-hidden", "true");
		const path = document.createElementNS("http://www.w3.org/2000/svg", "path");

		for (const [key, value] of Object.entries({ d: "M100 20 C96 -3 4 -3 0 18 M0 18 l-2.2 -7 M0 18 l3.4 -6", fill: "none", stroke: "currentColor", "stroke-width": "2", "vector-effect": "non-scaling-stroke" })) {
			path.setAttribute(key, value);
		}

		svg.append(path);
		back.append(svg, h("span", {}, `sent back ${rounds === 1 ? "once" : `${rounds} times`}`));
	}

	return h("ol", { class: rounds > 0 ? "line looped" : "line", "aria-label": "Steps" }, stations, rounds > 0 && back);
}

function live(view) {
	const run = view.runs.at(-1);

	if (view.state === "paused") {
		return h("p", { class: "live paused" }, h("b", {}, "Paused by the usage limit"), h("span", { class: "cut" }, `starts again at ${time(view.until)}`));
	}

	const act = run?.acts.at(-1);

	if (run === undefined || act === undefined || run.end !== undefined) {
		return h("p", { class: "live" }, h("b", {}, run?.end ? "Moving to the next step" : "Starting"));
	}

	const idle = ui.now - act.at;
	const [doing, what] = verb(act);

	return h("p", { class: `live ${idle > QUIET_MS ? "quiet" : ""}` },
		h("b", {}, idle > QUIET_MS ? `No action for ${span(idle)}, last:` : doing), h("code", { class: "cut" }, what), h("time", {}, `${span(idle)} ago`));
}

function money(view) {
	const pending = active(view) && view.runs.at(-1)?.end === undefined && view.runs.length > 0;

	return `${usd(view.cost)}${pending ? " + this step" : view.unknown ? " + unknown" : ""}`;
}

function card(view, opens) {
	const { task } = view;
	const run = view.runs.at(-1);

	return h("article", { class: "panel task" },
		h("p", { class: "where" }, h("span", {}, short(task.project)), link(issueUrl(task), `Issue #${task.issue}`),
			view.pr && link(prUrl(task, view.pr), `PR #${view.pr}`),
			h("span", { class: "end" }, h("span", {}, span((view.end ?? ui.now) - view.start)), h("span", {}, money(view)))),
		opens ? h("button", { class: "title", type: "button", "data-key": `open-${task.id}`, onclick: () => go(task.id) }, task.title) : h("h1", {}, task.title),
		line(view), active(view) && live(view),
		h("p", { class: "tools" },
			run?.model && active(view) ? h("span", {}, "Model ", h("b", {}, run.model)) : null,
			run && active(view) ? h("span", {}, "Skills ", h("b", {}, [...run.skills].join(", ") || "none yet")) : null,
			!active(view) && h("span", {}, tag(view), view.end ? ` at ${time(view.decided ?? view.end)}` : "")));
}

function needs(view) {
	const { task } = view;
	const [what, href, label] = {
		review: ["Review the pull request", prUrl(task, view.pr), `Open PR #${view.pr}`],
		needs_info: ["Answer a question", issueUrl(task), `Open issue #${task.issue}`],
		handed_back: ["Take over: the agent gave up", issueUrl(task), `Open issue #${task.issue}`],
		failed: ["Look at a failure", issueUrl(task), `Open issue #${task.issue}`],
	}[view.state];

	return h("li", {}, h("strong", {}, what), h("p", {}, task.title), h("p", { class: "soft" }, `${short(task.project)} · waiting ${span(ui.now - view.end)}`), link(href, label));
}

const upNext = () => queue.filter((item) => ms(item.from) <= ui.now && ui.now < ms(item.to) && (ui.project === null || item.project === ui.project));

function nowScreen(views) {
	const working = views.filter(active);
	// A new try of the same issue replaces what the last one was waiting for.
	const latest = (view) => !views.some((other) => other !== view && other.task.project === view.task.project && other.task.issue === view.task.issue && other.start > view.start);
	const waiting = views.filter((view) => ["review", "needs_info", "handed_back", "failed"].includes(view.state) && latest(view));
	const finished = views.filter((view) => !active(view) && sameDay(view.end, ui.now)).toSorted((a, b) => b.end - a.end);
	const next = upNext();

	return [
		h("header", { class: "head" }, h("h1", {}, working.length === 0 ? "Nothing is running" : `${working.length} ${working.length === 1 ? "task" : "tasks"} running`),
			h("p", { class: "soft" }, new Date(ui.now).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) + `, ${time(ui.now)}`)),
		h("div", { class: "now" },
			h("div", { class: "stack" },
				h("div", {}, working.length === 0 ? h("p", { class: "panel empty" }, "Label an issue on GitHub to start one.") : working.map((view) => card(view, true))),
				finished.length > 0 && h("section", {}, h("h2", {}, "Finished today"),
					h("ul", { class: "panel rows" }, finished.map((view) => h("li", {}, h("button", { type: "button", "data-key": `row-${view.task.id}`, onclick: () => go(view.task.id) },
						tag(view), h("span", { class: "cut" }, h("span", { class: "soft" }, `#${view.task.issue} `), view.task.title),
						h("span", { class: "num soft" }, span(view.end - view.start)), h("span", { class: "num", title: view.unknown ? "A stopped step has no recorded cost" : undefined }, usd(view.cost) + (view.unknown ? " +?" : "")))))))),
			h("div", { class: "stack" },
				h("section", {}, h("h2", {}, "Waiting for you", h("span", {}, String(waiting.length))),
					waiting.length === 0 ? h("p", { class: "panel empty" }, "Nothing needs you.") : h("ul", { class: "panel need" }, waiting.map(needs))),
				h("section", {}, h("h2", {}, "Up next", h("span", {}, String(next.length))),
					next.length === 0 ? h("p", { class: "panel empty" }, "The queue is empty.") : h("ul", { class: "panel need" }, next.map((item) =>
						h("li", { class: "plain" }, h("p", {}, item.title), h("p", { class: "soft" }, short(item.project)), link(issueUrl(item), `Open issue #${item.issue}`))))))),
	];
}

function step(view, run, index) {
	const key = `${view.task.id}-${index}`;
	const led = run.end === undefined ? (view.end ? "Stopped before it ended" : "Working now") : run.failure ? `Failed: ${run.failure}` : run.stage === "review" && run.next === "implement" ? "Sent back to implement" : run.next === "end" ? "Finished" : `Passed to ${NAMES[run.next]?.toLowerCase() ?? run.next}`;
	const checks = run.checks?.map((check) => `${check.check} ${check.ok ? "passed" : "FAILED"}`).join(", ");

	return h("li", { class: "step" },
		h("header", {}, h("time", { class: "soft" }, time(run.start)), h("b", {}, NAMES[run.stage] ?? run.stage), h("span", { class: "said" }, led),
			h("span", { class: "num soft" }, span((run.end ?? view.end ?? ui.now) - run.start)), h("span", { class: "num" }, run.cost === undefined ? "–" : usd(run.cost))),
		h("details", { open: ui.open.has(key), ontoggle: (event) => (event.target.open ? ui.open.add(key) : ui.open.delete(key)) },
			h("summary", { "data-key": `sum-${key}` }, `${run.acts.length} actions${run.model ? `, ${run.model}` : ""}`),
			run.said && h("p", {}, run.said), checks && h("p", {}, `Checks: ${checks}.`),
			h("ul", {}, run.acts.slice(-12).map((act) => { const [doing, what] = verb(act); return h("li", {}, h("time", { class: "soft" }, time(act.at)), h("span", {}, doing), h("code", { class: "cut" }, what)); }))));
}

function detail(view) {
	const top = Math.max(0.01, ...STAGES.map((stage) => costOf(view, stage)));
	const skills = [...new Set(view.runs.flatMap((run) => [...run.skills]))];

	return [
		h("button", { class: "backlink", type: "button", "data-key": "back", onclick: () => go(null) }, "← Back"),
		h("div", { class: "detail" },
			h("div", {}, card(view, false), h("section", {}, h("h2", {}, "What happened"), h("ol", { class: "panel" }, view.runs.map((run, index) => step(view, run, index))))),
			h("div", { class: "facts" },
				h("section", {}, h("h2", {}, "Cost", h("span", {}, money(view))), h("ul", {}, STAGES.map((stage) => {
					const bar = h("div", { class: "bar" });
					bar.style.inlineSize = `${(costOf(view, stage) / top) * 100}%`;

					return h("li", {}, h("span", {}, h("span", {}, NAMES[stage]), h("span", {}, usd(costOf(view, stage)))), bar);
				}))),
				h("section", {}, h("h2", {}, "Skills used"), skills.length === 0 ? h("p", { class: "soft" }, "None recorded.") : h("ul", {}, skills.map((skill) => h("li", {}, skill)))))),
	];
}

const costOf = (view, stage) => view.runs.filter((run) => run.stage === stage).reduce((sum, run) => sum + (run.cost ?? 0), 0);

function side(views) {
	const projects = [...new Set(tasks.map((task) => task.project))];
	const running = (project) => views.filter((view) => active(view) && (project === null || view.task.project === project)).length;
	const today = views.flatMap((view) => view.runs).filter((run) => run.end && sameDay(run.end, ui.now));
	const spent = today.reduce((sum, run) => sum + (run.cost ?? 0), 0);
	const started = views.filter((view) => sameDay(view.start, ui.now)).length;
	const project = (name, label) => h("li", {}, h("button", { type: "button", "aria-pressed": String(ui.project === name), "data-key": `project-${name}`, onclick: () => { ui.project = name; go(null); } }, name && h("span", { class: `swatch ${short(name)}`, "aria-hidden": "true" }), label, running(name) > 0 && h("span", { class: "end count", "aria-label": `${running(name)} running` }, String(running(name)))));

	return [
		h("p", { class: "brand" }, "Mira"),
		h("nav", { "aria-label": "Screens" }, h("ul", {},
			h("li", {}, h("button", { type: "button", "aria-current": ui.screen === "now" && "page", "data-key": "nav-now", onclick: () => show("now") }, "Now")),
			h("li", {}, h("button", { type: "button", disabled: true }, "History", h("span", { class: "end" }, "in the app"))),
			h("li", {}, h("button", { type: "button", "aria-current": ui.screen === "world" && "page", "data-key": "nav-world", onclick: () => show("world") }, "World")))),
		h("section", {}, h("h2", {}, "Projects"), h("ul", {}, project(null, "All projects"), projects.map((name) => project(name, short(name))))),
		h("div", { class: "limits" },
			h("div", {}, h("span", {}, h("span", {}, "Spent today"), h("span", {}, `${usd(spent)} of $${caps.dayUsd}`)), h("meter", { "aria-label": "Spent today", max: caps.dayUsd, high: caps.dayUsd * 0.8, value: spent })),
			h("div", {}, h("span", {}, h("span", {}, "Tasks today"), h("span", {}, `${started} of ${caps.deliveriesPerDay}`)), h("meter", { "aria-label": "Tasks today", max: caps.deliveriesPerDay, high: caps.deliveriesPerDay * 0.8, value: started }))),
	];
}

function render() {
	const key = document.activeElement?.dataset?.key;
	const every = tasks.map(read).filter((view) => view.start !== undefined);
	const shown = every.filter((view) => ui.project === null || view.task.project === ui.project);
	const picked = every.find((view) => view.task.id === ui.task);

	byId("side").replaceChildren(...side(every));

	if (picked) {
		byId("main").replaceChildren(...detail(picked));
	} else if (ui.screen === "world") {
		// The scene stays in the page, so its crates and robots keep moving.
		if (World.el.parentNode !== byId("main")) {
			byId("main").replaceChildren(World.el);
		}

		World.update(shown, upNext());
	} else {
		byId("main").replaceChildren(...nowScreen(shown));
	}

	byId("scrub").value = ui.now;
	byId("clock").textContent = new Date(ui.now).toLocaleTimeString("en-GB");
	byId("play").textContent = ui.playing ? "Pause" : "Play";

	if (key) {
		document.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
	}
}

function show(screen) {
	ui.screen = screen;
	go(null);
}

function go(id) {
	ui.task = id;
	render();
	byId("main").scrollTop = 0;
	byId("main").focus({ preventScroll: true });
}

Object.assign(byId("scrub"), { min: first, max: last, step: 1000 });
byId("scrub").addEventListener("input", (event) => { ui.now = Number(event.target.value); render(); });
byId("play").addEventListener("click", () => { ui.playing = !ui.playing; if (ui.now >= last) { ui.now = first; } render(); });
document.addEventListener("keydown", (event) => { if (event.key === "Escape" && ui.task) { go(null); } });
setInterval(() => {
	if (!ui.playing) {
		return;
	}

	const idle = !tasks.map(read).some((view) => view.start !== undefined && active(view));
	// Nothing runs: jump to just before the next event instead of watching an empty line.
	const next = Math.min(...all.filter((at) => at > ui.now));

	const isFar = idle && next !== Infinity && next - ui.now > 5_000;

	ui.now = isFar ? next - 5_000 : Math.min(last, ui.now + 250 * Number(byId("speed").value));
	ui.playing = ui.now < last;
	render();
}, 250);
