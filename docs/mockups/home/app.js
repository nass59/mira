// Throwaway mock-up, to judge the look and how it moves. Every word in it is made up in data.js.
const { projects, items } = window.MOCK;
const ui = { screen: "home", project: null, id: null, reading: false, moment: "busy", done: false, fresh: null, folds: {} };
const $ = (id) => document.getElementById(id);
const usd = (n) => `$${n.toFixed(2)}`;
const cap = (word) => word[0].toUpperCase() + word.slice(1);

// Each state: its words, its tone, its icon and what the main button says.
const STATES = {
	review: ["PR to review", "you", "pr", (t) => `Review PR #${t.pr}`],
	ci_failed: ["CI failed", "bad", "cross", (t) => `Open PR #${t.pr}`],
	needs_info: ["Has a question", "you", "ask", (t) => `Answer on issue #${t.issue}`],
	handed_back: ["Handed back", "you", "back", (t) => `Open issue #${t.issue}`],
	interrupted: ["Interrupted", "you", "cut", (t) => `Open issue #${t.issue}`],
	outside: ["PR ready for review", "you", "pr", (t) => `Review PR #${t.pr}`],
	working: ["Implementing", "run", "run", (t) => `Open issue #${t.issue}`],
	draft: ["Draft PR", "run", "draft", (t) => `Open PR #${t.pr}`],
	merged: ["Merged", "ok", "merge", (t) => `Open PR #${t.pr}`],
	closed: ["Closed", "bad", "cross", (t) => `Open PR #${t.pr}`],
	stopped: ["Stopped", "bad", "stop", (t) => `Open issue #${t.issue}`],
	queued: ["Up next", "", "wait", (t) => `Open issue #${t.issue}`],
};
const WAITS = ["review", "ci_failed", "needs_info", "handed_back", "interrupted", "outside"];
const RUNS = ["working", "draft"];

const ICONS = {
	home: '<path d="M2.5 7 8 2.5 13.5 7v6.5h-4v-4h-3v4h-4z"/>',
	world: '<path d="m8 2 6 3.2-6 3.2-6-3.2zM2 5.2v5.4L8 14l6-3.4V5.2M8 8.4V14"/>',
	history: '<circle cx="8" cy="8" r="5.8"/><path d="M8 4.8V8l2.3 1.6"/>',
	pr: '<circle cx="4" cy="4" r="1.8"/><circle cx="4" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><path d="M4 5.8v4.4M12 10.2V6.5A2.5 2.5 0 0 0 9.5 4H8m1.6-1.9L7.7 4l1.9 1.9"/>',
	merge: '<circle cx="4.5" cy="3.8" r="1.8"/><circle cx="4.5" cy="12.2" r="1.8"/><circle cx="11.8" cy="8.5" r="1.8"/><path d="M4.5 5.6v4.8M4.6 5.6c.3 2 2 2.9 5.4 2.9"/>',
	cross: '<circle cx="8" cy="8" r="5.8"/><path d="m6 6 4 4m0-4-4 4"/>',
	ask: '<circle cx="8" cy="8" r="5.8"/><path d="M6.3 6.4a1.750 1.750 0 1 1 2.5 1.6c-.6.3-.8.6-.8 1.2M8 11.2v.1"/>',
	back: '<path d="M6 3.5 2.5 7 6 10.5M2.8 7h6.7a3.5 3.5 0 0 1 0 7H8"/>',
	cut: '<path d="M8 2.2a5.8 5.8 0 1 1-5.2 3.3M6.5 6v4M9.5 6v4"/>',
	run: '<circle cx="8" cy="8" r="5.8"/><path d="M8 4.6a3.4 3.4 0 0 1 0 6.8z" fill="currentColor"/>',
	draft: '<circle cx="8" cy="8" r="5.8" stroke-dasharray="2.6 2"/>',
	stop: '<circle cx="8" cy="8" r="5.8"/><path d="M6.2 6.2h3.6v3.6H6.2z"/>',
	wait: '<circle cx="8" cy="8" r="5.8"/>',
	check: '<circle cx="8" cy="8" r="5.8"/><path d="m5.5 8.2 1.7 1.7 3.4-3.7"/>',
	cost: '<path d="M3 13V8.5M8 13V3M13 13V6"/>',
};
const icon = (name, tone = "") => `<svg class="icon" data-tone="${tone}" viewBox="0 0 16 16" aria-hidden="true">${ICONS[name]}</svg>`;
const swatch = (project) => `<i class="swatch" style="background:var(--project-${projects[project]})"></i>`;
const place = (t) => `<span class="place">${swatch(t.project)}${t.project}</span>`;

const costOf = (tries) => tries.flatMap((t) => t.steps).reduce((sum, step) => sum + (step[4] ?? 0), 0);
const spent = (t) => usd(costOf(t.tries)) + (t.state === "working" ? " so far" : t.state === "interrupted" ? " + unknown" : "") + (t.tries.length > 1 ? `, ${t.tries.length} tries` : "");
const stateOf = (t) => (t.queued ? "queued" : t.state);

// What the chosen moment and project leave to show.
function shown() {
	return items
		.filter((t) => (ui.project === null || t.project === ui.project))
		.filter((t) => ui.moment !== "clear" || t.state === "merged" || t.state === "stopped")
		.filter((t) => ui.moment !== "off" || t.state !== "working");
}

function groups() {
	const all = shown();

	if (ui.screen === "history") {
		const tasks = all.filter((t) => t.tries);

		return ["Today", "Yesterday"].map((day) => [day, tasks.filter((t) => t.day === day)]);
	}

	return [
		["Waiting for you", all.filter((t) => WAITS.includes(t.state))],
		["Running", all.filter((t) => RUNS.includes(t.state))],
		["Up next", all.filter((t) => t.queued)],
		["Recently finished", all.filter((t) => t.state === "merged" || t.state === "stopped")],
	];
}

function side() {
	const waiting = shown().filter((t) => WAITS.includes(t.state)).length;
	const silent = ui.moment === "silent";
	const off = ui.moment === "off";
	const today = items.filter((t) => t.day === "Today" && (ui.moment !== "clear" || t.state === "merged")).flatMap((t) => t.tries).filter((t) => !t.when.includes("yesterday"));
	const nav = (name, count = 0) => `<button type="button" id="go-${name}" data-screen="${name}" ${ui.screen === name ? 'aria-current="page"' : ""}>${icon(name)}${cap(name)}${count ? `<b class="count" aria-label="${count} waiting">${count}</b>` : ""}</button>`;
	const waitsIn = (name) => items.filter((t) => t.project === name && ui.moment !== "clear" && WAITS.includes(t.state)).length;
	const project = (name, label, mark, count = 0) => `<button type="button" id="p-${name}" data-project="${name}" aria-pressed="${(ui.project ?? "") === name}">${mark}<span class="cut">${label}</span>${count ? `<span class="count" aria-label="${count} waiting">${count}</span>` : ""}</button>`;
	// A limit only takes colour once four fifths of it are gone.
	const limit = (label, value, text, max) => `<p data-tone="${value >= max * 0.8 ? "you" : ""}"><span>${label}</span><span><b>${text}</b> of ${label === "Spent" ? "$" : ""}${max}</span></p>`;

	$("side").innerHTML = `
		<div class="lights" aria-hidden="true"><i></i><i></i><i></i></div>
		<nav aria-label="Screens">${nav("home", waiting)}${nav("world")}${nav("history")}</nav>
		<section><h2>Projects</h2>${project("", "All projects", '<i class="swatch all"></i>')}${Object.keys(projects).map((name) => project(name, name, swatch(name), waitsIn(name))).join("")}</section>
		<div class="today"><h2>Today</h2>${limit("Spent", costOf(today), usd(costOf(today)), 30)}${limit("Tries", today.length, today.length, 10)}</div>
		<button type="button" class="status" popovertarget="why" data-tone="${silent ? "you" : ""}"><i></i><span>${silent ? "Can't check GitHub<small>Last checked 14:05</small>" : `${off ? "Factory off" : "Factory on"}<small>GitHub checked 14:29</small>`}</span></button>
		<div id="why" popover><h2>Factory and GitHub</h2>${off ? "<p>The factory is off, so labelled issues don't start.</p><code>factory dev</code>" : "<p>A factory is running. Mira can't tell for which project.</p>"}${silent ? "<p>You are signed out of GitHub. Until it answers, what waits for you may be out of date.</p><code>gh auth login</code>" : "<p>Mira asks GitHub every 30 seconds.</p>"}</div>`;
}

// What waits says where and why. The rest is one line: its group already says what it is.
function row(t) {
	const [words, tone, name] = STATES[stateOf(t)];
	const waits = WAITS.includes(t.state);
	const where = ui.project === null ? place(t) : "";
	const under = waits ? `<span class="under">${where}<span>${t.outside ? "Your own PR" : words}</span></span>` : "";
	const aside = t.has ? `Has PR #${t.has}` : (t.age ?? "");

	return `<li><button type="button" class="row${waits ? "" : " small"}${ui.fresh === t.id ? " fresh" : ""}" id="row-${t.id}" data-id="${t.id}" ${ui.id === t.id ? 'aria-current="true"' : ""}>
		${icon(name, tone)}<span class="title${waits ? "" : " cut"}">${t.title}</span>${under}<time>${aside}</time>
		<span class="spoken">${waits ? "" : `${words}, ${t.project}`}</span>
	</button></li>`;
}

// The title of the list already says "waiting". What needs nothing from you stays folded until you open it.
function group(name, tasks, isClear) {
	const rows = `<ul>${tasks.map(row).join("")}</ul>`;

	if (name === "Waiting for you") {
		return `<section aria-label="${name}">${rows}</section>`;
	}

	const isOff = name === "Up next" && ui.moment === "off";
	const folds = name === "Up next" || name === "Recently finished";
	const isOpen = ui.folds[name] ?? (!folds || isOff || (isClear && name === "Recently finished"));

	return `<details class="group" data-group="${name}" ${isOpen ? "open" : ""}><summary>${name} <span>${tasks.length}</span></summary>${isOff ? '<p class="note">The factory is off, so these won\'t start. <code>factory dev</code></p>' : ""}${rows}</details>`;
}

function list() {
	const all = groups();
	const waiting = ui.screen === "home" ? all[0][1].length : 0;
	const top = $("list").scrollTop;
	let head = "<h1>History</h1>";

	if (ui.screen === "home") {
		head = waiting === 0 ? "<h1>All clear</h1><p>Nothing needs you.</p>" : `<h1>${waiting === 1 ? "1 thing needs you" : `${waiting} things need you`}</h1>`;

		if (ui.moment === "silent") {
			head += '<p data-tone="you">Can\'t check GitHub. Last checked 14:05</p>';
		}
	}

	const costs = `<ul><li><button type="button" class="row small" id="row-costs" data-id="costs" ${ui.id === "costs" ? 'aria-current="true"' : ""}>${icon("cost")}<span class="title">Costs</span><time>${usd(costOf(all.flatMap(([, tasks]) => tasks).flatMap((t) => t.tries ?? [])))}</time></button></li></ul>`;

	$("list").innerHTML = `<header>${head}</header>${ui.screen === "history" ? costs : ""}${all
		.filter(([, tasks]) => tasks.length > 0)
		.map(([name, tasks]) => group(name, tasks, waiting === 0))
		.join("")}`;
	$("list").scrollTop = top;
}

const paragraphs = (text) => text.split("\n\n").map((part) => `<p>${part}</p>`).join("");

function steps(aTry) {
	const { steps: done, todo = [] } = aTry;
	const row = ([at, stage, result, took, cost, report, tone]) => `<li data-tone="${tone ?? ""}"><details>
		<summary>${icon(tone === "run" ? "run" : tone === "bad" ? "cross" : tone === "you" ? (stage === "Triage" ? "ask" : result === "Cut short" ? "cut" : "back") : "check", tone || "ok")}
			<strong>${stage}</strong><span class="cut result">${result}</span><span class="figures">${took}<span>${cost === null ? "–" : usd(cost)}</span></span></summary>
		<div class="report"><p><time>Started ${at}</time></p>${paragraphs(report)}</div></details></li>`;

	return `<ol class="steps">${done.map(row).join("")}${todo.map((stage) => `<li class="todo">${icon("wait")}<strong>${stage}</strong><span>Not started</span></li>`).join("")}</ol>`;
}

// What you need to decide, before anything else: why it stopped and the report that explains it.
function lead(t, aTry) {
	const [, stage, result, , , report] = aTry.steps[aTry.show ?? aTry.steps.length - 1];
	const reason = aTry.reason ? `${cap(aTry.reason)}.` : `${stage}: ${result[0].toLowerCase()}${result.slice(1)}`;

	return `<section class="lead"><h2>${reason}</h2>${paragraphs(report)}${t.state === "interrupted" ? "<p>Start it again with <code>factory dev</code></p>" : ""}</section>`;
}

function timeline(t) {
	return t.tries.map((aTry, index) => {
		const isLatest = index === t.tries.length - 1;
		const [words, tone] = STATES[aTry.state];

		if (t.tries.length === 1) {
			return steps(aTry);
		}

		return `<details class="try" ${isLatest ? "open" : ""}><summary><strong>Try ${index + 1}</strong><span data-tone="${aTry.label ? "" : tone}">${aTry.label ?? words}</span>${aTry.round ? `<span>Change round on PR #${aTry.round}</span>` : ""}<span class="figures">${usd(costOf([aTry]))}<time>${aTry.when}</time></span></summary>${steps(aTry)}</details>`;
	}).join("");
}

function bars(costs) {
	const most = Math.max(...costs.map(([, cost]) => cost));

	return `<ul class="bars">${costs.map(([name, cost, colour]) => `<li><span>${name}</span><i style="inline-size:${(cost / most) * 100}%;${colour ? `background:var(--project-${colour})` : ""}"></i><span>${usd(cost)}</span></li>`).join("")}</ul>`;
}

function costBy(tries, keyOf) {
	const costs = new Map();

	for (const [aTry, t] of tries) {
		for (const step of aTry.steps) {
			costs.set(keyOf(step, t, aTry), (costs.get(keyOf(step, t, aTry)) ?? 0) + (step[4] ?? 0));
		}
	}

	return [...costs];
}

function costsPane() {
	const tries = shown().filter((t) => t.tries).flatMap((t) => t.tries.map((aTry) => [aTry, t]));

	return `<article><header class="top"><div><h1>Costs</h1><p class="meta">${usd(costOf(tries.map(([aTry]) => aTry)))} over ${tries.length} tries. The cost of an interrupted or running step isn't known.</p></div></header>
		<section><h2>By project</h2>${bars(costBy(tries, (_, t) => t.project).map(([name, cost]) => [name, cost, projects[name]]))}</section>
		<section><h2>By step</h2>${bars(costBy(tries, (step) => step[1]))}</section>
		<section><h2>By day</h2>${bars(costBy(tries, (_, t, aTry) => (aTry.when.includes("yesterday") ? "Yesterday" : "Today")))}</section></article>`;
}

function pane() {
	const back = '<button type="button" class="back" id="back">← Back to the list</button>';
	const t = items.find(({ id }) => id === ui.id);

	if (ui.screen === "world") {
		$("pane").innerHTML = '<div class="nothing"><p>World keeps its design, so this mock-up leaves it out.</p><p><a href="../now/index.html#world">Open the World mock-up</a></p></div>';

		return;
	}

	if (ui.id === "costs") {
		$("pane").innerHTML = back + costsPane();

		return;
	}

	if (t === undefined) {
		$("pane").innerHTML = '<div class="nothing"><p>Nothing to show for this project.</p></div>';

		return;
	}

	const [words, tone, name, action] = STATES[stateOf(t)];
	const last = t.tries?.at(-1);
	const url = "https://github.com/";
	const answer = action(t);
	const links = [answer.includes("issue") ? "" : `<a href="${url}" target="_blank" rel="noreferrer">Issue #${t.issue}</a>`, t.pr && !answer.includes("PR") ? `<a href="${url}" target="_blank" rel="noreferrer">PR #${t.pr}</a>` : ""].join("");

	$("pane").innerHTML = `${back}<article>
		<header class="top">
			<div>
				<p class="state" data-tone="${tone}">${icon(name, tone)}<strong>${words}</strong>${t.age ? `<span>${t.state === "merged" || t.state === "stopped" ? `${t.age} ago` : `for ${t.age}`}</span>` : ""}</p>
				<h1>${t.title}</h1>
				<p class="meta">${place(t)}${links}${t.tries ? `<span>${spent(t)}</span>` : ""}${t.risk ? `<span>${t.risk} risk</span>` : ""}</p>
			</div>
			<a class="main${WAITS.includes(t.state) ? "" : " quiet"}" id="act" href="${url}" target="_blank" rel="noreferrer">${answer} <span aria-hidden="true">↗</span></a>
		</header>
		${t.tries ? `${lead(t, last)}<section><h2>What happened</h2>${timeline(t)}</section>
			<details class="more"><summary>Cost, size and skills</summary><div class="facts">
				<div><h2>Cost by step</h2>${bars(costBy(t.tries.map((aTry) => [aTry, t]), (step) => step[1]))}</div>
				<div>${t.risk ? `<h2>${t.risk} risk, ${t.points} ${t.points === 1 ? "point" : "points"}</h2><p>${t.why}</p>` : ""}<h2>Skills the agent opened</h2><p>${t.skills.join(", ")}</p></div>
			</div></details>` : ""}
		${t.outside ? `<p>${t.ci}. You opened this pull request without the factory, so Mira has no steps or cost for it.</p>` : ""}
		${t.queued ? `<p>${t.has ? `PR #${t.has} already works on this issue. The factory doesn't check, so it could do the same work twice. Remove the label if you don't want that.` : ui.moment === "off" ? "The factory is off, so this won't start." : "The factory starts this when it has room."}</p>` : ""}
	</article>`;
}

// Always one item open: the first of the list, unless you chose another.
function render() {
	const focused = document.activeElement?.id;

	const ids = [...(ui.screen === "history" ? ["costs"] : []), ...groups().flatMap(([, tasks]) => tasks.map(({ id }) => id))];

	if (!ids.includes(ui.id)) {
		ui.id = ids[0];
		ui.reading = false;
	}

	$("app").dataset.screen = ui.screen;
	$("app").dataset.reading = ui.reading;
	$("event").disabled = ui.done || ui.moment === "clear" || ui.moment === "off";
	side();
	list();
	pane();
	ui.fresh = null;

	if (focused) {
		$(focused)?.focus({ preventScroll: true });
	}
}

document.addEventListener("click", ({ target }) => {
	const button = target.closest("button");

	if (!button) {
		return;
	}

	const { screen, project, id } = button.dataset;

	if (screen) {
		Object.assign(ui, { screen, id: null, reading: false });
	} else if (project !== undefined) {
		Object.assign(ui, { project: project || null });
	} else if (id) {
		Object.assign(ui, { id, reading: true });
		$("pane").scrollTop = 0;
	} else if (button.id === "back") {
		ui.reading = false;
	} else if (button.id === "event") {
		finish();
	} else {
		return;
	}

	render();

	if (button.id === "back") {
		$(`row-${ui.id}`)?.focus();
	}
});

// The one change worth a motion: a task that ran now waits for you. What you read stays open.
function finish() {
	const t = items.find(({ id }) => id === "f37");
	const [aTry] = t.tries;

	Object.assign(t, { state: "review", age: "now", pr: 45 });
	Object.assign(aTry, { state: "review", ended: "14:41", todo: [], show: 2 });
	aTry.steps.splice(1, 1,
		["14:21", "Implement", "Built, checks passed", "17m", 1.96, "Code blocks are indexed, and a result shows the line that matched."],
		["14:38", "Review", "No findings", "2m", 0.72, "The index grows by about a tenth. Search stays as fast on the largest notebook."],
		["14:40", "Pull request", "Opened PR #45", "20s", 0.09, "Closes #37."]);
	Object.assign(ui, { done: true, fresh: t.id });
}

// Remembers a group you fold or unfold.
$("list").addEventListener("click", ({ target }) => {
	const fold = target.closest("summary")?.parentElement;

	if (fold) {
		ui.folds[fold.dataset.group] = !fold.open;
	}
});

$("moment").addEventListener("change", ({ target }) => {
	Object.assign(ui, { moment: target.value, id: null, folds: {} });
	render();
});
$("theme").addEventListener("change", ({ target }) => {
	document.documentElement.style.colorScheme = target.value;
});
render();
