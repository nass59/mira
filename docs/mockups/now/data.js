// Made-up projects, issues and costs. Events carry the names and fields the factory writes to events.jsonl, plus
// `model` and `skills` on run.started, which it does not log yet.
(() => {
	const SONNET = "claude-sonnet-5-6";
	const OPUS = "claude-opus-5-6";
	const SKILLS = { triage: ["triage"], implement: ["tdd"], review: ["review"], pr: ["write-pr"] };
	const at = (clock) => new Date(`2026-01-15T${clock}`).toISOString();
	const task = (id, project, issue, title, start, ...events) => ({ id, project, issue, title, events: [{ ts: at(start), type: "delivery.started" }, ...events.flat()] });
	// One Run: its start and end, what it cost, where it went next, what it said, and its actions as [clock, tool, summary].
	const run = (stage, start, end, costUsd, next, summary, acts = [], more = {}) => [
		{ ts: at(start), type: "run.started", stage, model: stage === "triage" || stage === "pr" ? SONNET : OPUS, skills: SKILLS[stage] },
		...acts.map(([clock, tool, what]) => ({ ts: at(clock), type: "run.activity", stage, tool, summary: what })),
		...(more.checks ? [{ ts: at(end), type: "checks.finished", checks: more.checks }] : []),
		...(end ? [{ ts: at(end), type: "run.finished", stage, costUsd, next, summary, failure: more.failure }] : []),
	];
	const done = (clock, outcome = "done") => ({ ts: at(clock), type: "delivery.finished", outcome });
	const pr = (clock, number) => ({ ts: at(clock), type: "pr.opened", number });
	const merged = (clock) => ({ ts: at(clock), type: "gate.decided", decision: "approved" });
	const green = { checks: [{ check: "lint", ok: true }, { check: "typecheck", ok: true }, { check: "test", ok: true }] };

	window.MOCK = {
		startAt: at("14:26:40"),
		caps: { dayUsd: 30, deliveriesPerDay: 10 },
		queue: [
			{ project: "acme/atlas-shop", issue: 91, title: "Remember the chosen currency", from: at("14:05:00"), to: at("14:48:00") },
			{ project: "acme/field-notes", issue: 38, title: "Sort notes by last edit", from: at("14:12:00"), to: at("17:20:00") },
		],
		tasks: [
			task("a", "acme/atlas-shop", 84, "Empty cart page says what to do next", "09:10:00",
				run("triage", "09:10:05", "09:11:20", 0.19, "implement", "Ready. One page and its test.", [["09:10:20", "Read", "src/cart/page.tsx"]]),
				run("implement", "09:11:30", "09:19:10", 1.42, "review", "The empty cart now links to the best sellers.", [["09:12:00", "Read", "src/cart/empty.tsx"], ["09:14:30", "Write", "src/cart/empty.tsx"], ["09:18:20", "Bash", "bun run test"]], green),
				run("review", "09:19:20", "09:20:40", 0.61, "pr", "No findings.", [["09:19:50", "Bash", "git diff main...HEAD"]]),
				run("pr", "09:20:45", "09:21:05", 0.08, "end", "Closes #84.", [["09:20:55", "Bash", "git log main..HEAD"]]),
				pr("09:21:15", 88), done("09:21:15"), merged("10:02:00")),
			task("b", "acme/field-notes", 31, "Export a notebook as Markdown", "13:20:00",
				run("triage", "13:20:05", "13:21:30", 0.22, "implement", "Ready. Export one notebook, images left out.", [["13:20:30", "Read", "src/notebook/store.ts"]]),
				run("implement", "13:21:40", "13:34:00", 2.36, "review", "A notebook exports to one Markdown file.", [["13:24:00", "Write", "src/export/markdown.ts"], ["13:31:10", "Bash", "bun run test"]], green),
				run("review", "13:34:10", "13:35:50", 0.88, "pr", "No findings.", [["13:34:40", "Bash", "git diff main...HEAD"]]),
				run("pr", "13:36:00", "13:36:20", 0.1, "end", "Closes #31.", [["13:36:10", "Bash", "git log main..HEAD"]]),
				pr("13:36:30", 36), done("13:36:30"), merged("15:05:00")),
			task("c", "acme/field-notes", 35, "Sync notes between two computers", "13:50:00",
				run("triage", "13:50:05", "13:51:40", 0.24, "end", "Which one wins when a note changed on both computers? The issue does not say.", [["13:50:40", "Read", "docs/storage.md"]]),
				done("13:51:45", "needs_info")),
			task("d", "acme/atlas-shop", 87, "Filter products by size and colour", "14:02:00",
				run("triage", "14:02:05", "14:03:20", 0.26, "implement", "Ready. Both filters live in the address, so a filtered list can be shared.", [["14:02:20", "Read", "src/products/list.tsx"], ["14:02:50", "Bash", "rg \"searchParams\" src"]]),
				run("implement", "14:03:30", "14:15:40", 3.05, "review", "Size and colour filters work together and survive a reload.", [["14:03:40", "Skill", "ui-sdk"], ["14:05:00", "Read", "src/products/query.ts"], ["14:08:10", "Write", "src/products/filters.tsx"], ["14:12:00", "browser_navigate", "http://localhost:3000/products"], ["14:12:20", "browser_take_screenshot", ""], ["14:14:50", "Bash", "bun run test"]], green),
				run("review", "14:15:50", "14:17:30", 0.94, "implement", "One finding: choosing a colour resets the page number to 1 only on the first click.", [["14:16:10", "Bash", "git diff main...HEAD"], ["14:17:00", "Read", "src/products/filters.tsx"]]),
				run("implement", "14:17:40", "14:28:30", 1.12, "review", "Every filter change now goes back to page 1, with a test.", [["14:18:00", "Read", "src/products/filters.tsx"], ["14:21:10", "Edit", "src/products/filters.tsx"], ["14:24:00", "browser_navigate", "http://localhost:3000/products?colour=blue"], ["14:26:10", "Write", "src/products/filters.test.ts"], ["14:27:40", "Bash", "bun run test src/products"]], green),
				run("review", "14:28:40", "14:29:50", 0.48, "pr", "No findings. The page number is fixed.", [["14:29:00", "Bash", "git diff main...HEAD"]]),
				run("pr", "14:30:00", "14:30:20", 0.12, "end", "Closes #87.", [["14:30:10", "Bash", "git log main..HEAD"]]),
				pr("14:30:30", 93), done("14:30:30"), merged("16:20:00")),
			task("e", "acme/field-notes", 37, "Search finds words inside code blocks", "14:20:00",
				run("triage", "14:20:05", "14:21:30", 0.21, "implement", "Ready. The search index skips code blocks on purpose; remove that rule.", [["14:20:30", "Read", "src/search/index.ts"]]),
				run("implement", "14:21:40", "14:41:00", 2.18, "review", "Code blocks are indexed, and results show the line that matched.", [["14:22:00", "Read", "src/search/index.ts"], ["14:23:30", "Edit", "src/search/index.ts"], ["14:26:25", "Bash", "bun run test src/search"], ["14:27:20", "Edit", "src/search/result.tsx"], ["14:39:50", "Bash", "bun run test"]], green),
				{ ts: at("14:41:10"), type: "delivery.paused", stage: "review", until: at("15:00:00") },
				run("review", "15:00:05", "15:01:20", 0.72, "pr", "No findings.", [["15:00:30", "Bash", "git diff main...HEAD"]]),
				run("pr", "15:01:30", "15:01:50", 0.09, "end", "Closes #37.", [["15:01:40", "Bash", "git log main..HEAD"]]),
				pr("15:02:00", 39), done("15:02:00"), merged("16:22:00")),
			task("f", "acme/atlas-shop", 91, "Remember the chosen currency", "14:48:00",
				run("triage", "14:48:05", "14:49:10", 0.2, "implement", "Ready. Keep it in a cookie, so the first page is right.", [["14:48:30", "Read", "src/money/format.ts"]]),
				run("implement", "14:49:20", "15:04:00", 2.6, "end", "The tests still fail after three tries.", [["14:52:00", "Edit", "src/money/format.ts"], ["15:03:20", "Bash", "bun run test"]], { checks: [{ check: "lint", ok: true }, { check: "test", ok: false }], failure: "the test check failed" }),
				done("15:04:10", "handed_back")),
			task("g", "acme/field-notes", 38, "Sort notes by last edit", "17:20:00",
				run("triage", "17:20:05", "17:21:10", 0.18, "implement", "Ready. The list is already sorted once; change its key.", [["17:20:30", "Read", "src/list/sort.ts"]]),
				run("implement", "17:21:20", "17:31:00", 1.55, "review", "Notes sort by last edit, and keep their place while you type.", [["17:22:00", "Read", "src/list/sort.ts"], ["17:24:10", "Edit", "src/list/sort.ts"], ["17:27:00", "Write", "src/list/sort.test.ts"], ["17:30:20", "Bash", "bun run test src/list"]], green),
				run("review", "17:31:10", "17:32:30", 0.55, "pr", "No findings.", [["17:31:40", "Bash", "git diff main...HEAD"]]),
				run("pr", "17:32:40", "17:33:00", 0.09, "end", "Closes #38.", [["17:32:50", "Bash", "git log main..HEAD"]]),
				pr("17:33:10", 41), done("17:33:10"), merged("18:05:00")),
			task("h", "acme/atlas-shop", 95, "Show delivery dates in the basket", "22:10:00",
				run("triage", "22:10:05", "22:11:20", 0.21, "implement", "Ready. The dates come from the carrier table.", [["22:10:40", "Read", "src/delivery/dates.ts"]]),
				run("implement", "22:11:30", "22:26:00", 2.75, "review", "Each basket line shows its delivery date.", [["22:12:00", "Skill", "ui-sdk"], ["22:13:20", "Read", "src/basket/line.tsx"], ["22:15:00", "Write", "src/delivery/format.ts"], ["22:18:30", "Edit", "src/basket/line.tsx"], ["22:20:10", "Edit", "src/basket/basket.tsx"], ["22:22:00", "browser_navigate", "http://localhost:3000/basket"], ["22:24:40", "Bash", "bun run test"]], green),
				run("review", "22:26:10", "22:27:50", 0.8, "pr", "No findings.", [["22:26:50", "Bash", "git diff main...HEAD"]]),
				run("pr", "22:28:00", "22:28:20", 0.11, "end", "Closes #95.", [["22:28:10", "Bash", "git log main..HEAD"]]),
				pr("22:28:30", 96), done("22:28:30")),
		],
	};
})();
