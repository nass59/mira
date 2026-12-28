// Made-up projects, issues, reports and costs. A step is [time, stage, result, how long, cost, report, tone].
// The step `show` points at, or else the last one, is what you read first.
window.MOCK = {
	projects: { "atlas-shop": 1, "field-notes": 2, "tide-clock": 3 },
	// The days before the tasks below: what each project cost, in the order above.
	// How those days divide between the steps.
	shares: { Triage: 0.08, Implement: 0.68, Review: 0.21, "Pull request": 0.03 },
	before: [["2 Jan", 4.2, 0, 1.1], ["3 Jan", 0, 0, 0], ["4 Jan", 0, 2.9, 0], ["5 Jan", 6.8, 3.1, 0], ["6 Jan", 9.4, 2.2, 1.9], ["7 Jan", 5.1, 4.6, 0], ["8 Jan", 11.3, 3.8, 2.4], ["9 Jan", 7.2, 1.5, 0], ["10 Jan", 0, 0, 3.3], ["11 Jan", 2.4, 0, 0], ["12 Jan", 8.6, 5.2, 0], ["13 Jan", 6.3, 7.4, 1.6]],
	items: [
		{ id: "a87", project: "atlas-shop", issue: 87, pr: 93, state: "review", age: "2h", day: "Today", title: "Filter products by size and colour", points: 3, risk: "Low", why: "One page and its query. Nothing is stored.", skills: ["triage", "ui-sdk", "tdd", "review"],
			tries: [{ when: "10:02", state: "review", ended: "10:30", steps: [
				["10:02", "Triage", "Ready to build", "1m", 0.26, "Both filters live in the address, so a filtered list can be shared."],
				["10:03", "Implement", "Built, checks passed", "12m", 3.05, "Size and colour filters work together and survive a reload."],
				["10:15", "Review", "Sent back", "2m", 0.94, "One finding: choosing a colour goes back to page 1 only on the first click.", "you"],
				["10:17", "Implement", "Fixed, checks passed", "11m", 1.12, "Every filter change now goes back to page 1, with a test that fails without the fix."],
				["10:28", "Review", "No findings", "1m", 0.48, "The page number is fixed. The filters keep their order in the address, so two people who choose the same ones share one link.\n\nTo check by hand: choose a colour on page 3, then use the back button."],
				["10:30", "Pull request", "Opened PR #93", "20s", 0.12, "Closes #87."]], show: 4 }] },
		{ id: "f35", project: "field-notes", issue: 35, state: "needs_info", age: "1h", day: "Today", title: "Sync notes between two computers", points: null, risk: null, skills: ["triage"],
			tries: [{ when: "13:20", state: "needs_info", ended: "13:22", steps: [
				["13:20", "Triage", "Has a question", "2m", 0.24, "Which note wins when the same one changed on both computers? The issue doesn't say.\n\nI would keep both and mark the older one as a copy, since nothing is lost. Answer on the issue, and the factory starts again.", "you"]] }] },
		{ id: "a91", project: "atlas-shop", issue: 91, pr: 97, state: "ci_failed", age: "40m", day: "Today", title: "Remember the chosen currency", points: 2, risk: "Medium", why: "Every price on the site goes through this code.", skills: ["triage", "tdd", "review"],
			tries: [
				{ when: "yesterday 16:48", state: "handed_back", ended: "yesterday 17:04", reason: "the tests still failed after three rounds", steps: [
					["16:48", "Triage", "Ready to build", "1m", 0.2, "Keep it in a cookie, so the first page is already right."],
					["16:49", "Implement", "The test check failed", "15m", 2.6, "Two tests expect prices in euros and I could not tell if they are still wanted.", "bad"]] },
				{ when: "13:05", state: "ci_failed", ended: "13:48", reason: "“end-to-end” failed on GitHub", steps: [
					["13:05", "Implement", "Built, checks passed", "31m", 2.18, "The currency is read once per request. The two old tests now choose their currency themselves."],
					["13:36", "Review", "No findings", "2m", 0.71, "The cookie holds only the currency code."],
					["13:38", "Pull request", "Opened PR #97", "20s", 0.1, "Closes #91. CI then failed on “end-to-end”: the basket total still shows euros after a reload.", "bad"]] }] },
		{ id: "t12", project: "tide-clock", issue: 12, state: "interrupted", age: "25m", day: "Today", title: "Show the next low tide on the lock screen", points: 5, risk: "Medium", why: "First code that runs outside the app.", skills: ["triage"],
			tries: [{ when: "13:50", state: "interrupted", ended: "14:05", reason: "the factory stopped while it was building", steps: [
				["13:50", "Triage", "Ready to build", "2m", 0.31, "One widget in one size. The times come from the table the app already has."],
				["13:52", "Implement", "Cut short", "13m", null, "No report: the factory stopped before the end.", "you"]] }] },
		{ id: "o44", outside: true, project: "field-notes", issue: 41, pr: 44, state: "outside", age: "20m", title: "Keyboard shortcuts for the notes list", ci: "CI passed" },
		{ id: "f37", project: "field-notes", issue: 37, state: "working", age: "9m", day: "Today", title: "Search finds words inside code blocks", points: 2, risk: "Low", why: "One rule to remove, and tests cover the index.", skills: ["triage"],
			tries: [{ when: "14:20", state: "working", steps: [
				["14:20", "Triage", "Ready to build", "1m", 0.21, "The index skips code blocks on purpose. Remove that rule."],
				["14:21", "Implement", "Running bun run test src/search", "8m", null, "Working for 8 minutes. The report comes when this step ends.\n\nLast three actions: read src/search/index.ts, edited it, then ran its tests.", "run"]], todo: ["Review", "Pull request"] }] },
		{ id: "o98", outside: true, project: "atlas-shop", issue: 90, pr: 98, state: "draft", age: "1d", title: "Move the checkout to the new payment form", ci: "CI is running" },
		{ id: "q95", queued: true, project: "atlas-shop", issue: 95, title: "Show delivery dates in the basket" },
		{ id: "q41", queued: true, project: "field-notes", issue: 41, title: "Keyboard shortcuts for the notes list", has: 44 },
		{ id: "a84", project: "atlas-shop", issue: 84, pr: 88, state: "merged", age: "4h", day: "Today", title: "Empty basket page says what to do next", points: 1, risk: "Low", why: "One page without logic.", skills: ["triage", "review"],
			tries: [{ when: "09:10", state: "merged", ended: "10:32", steps: [
				["09:10", "Triage", "Ready to build", "1m", 0.19, "One page and its test."],
				["09:11", "Implement", "Built, checks passed", "8m", 1.42, "The empty basket now links to the best sellers."],
				["09:19", "Review", "No findings", "1m", 0.61, "Nothing to change."],
				["09:21", "Pull request", "Opened PR #88", "20s", 0.08, "Closes #84. Merged at 10:32.", "ok"]] }] },
		{ id: "f31", project: "field-notes", issue: 31, pr: 36, state: "merged", age: "1d", day: "Yesterday", title: "Export a notebook as Markdown", points: 3, risk: "Low", why: "It only reads notes.", skills: ["triage", "tdd", "review"],
			tries: [
				{ when: "yesterday 11:20", state: "closed", label: "Changes asked", ended: "yesterday 11:36", steps: [
					["11:20", "Triage", "Ready to build", "1m", 0.22, "Export one notebook, images left out."],
					["11:21", "Implement", "Built, checks passed", "13m", 2.36, "A notebook exports to one Markdown file."],
					["11:34", "Review", "No findings", "2m", 0.88, "Nothing to change."],
					["11:36", "Pull request", "Opened PR #36", "20s", 0.1, "Closes #31."]] },
				{ when: "yesterday 14:05", state: "merged", round: 36, ended: "yesterday 15:05", steps: [
					["14:05", "Implement", "Built, checks passed", "6m", 0.84, "The file name now follows the notebook's title, as you asked on the pull request."],
					["14:11", "Review", "No findings", "1m", 0.4, "The change does what the comment asked. Merged at 15:05.", "ok"]] }] },
		{ id: "t9", project: "tide-clock", issue: 9, state: "stopped", age: "1d", day: "Yesterday", title: "Offer a second harbour", points: 8, risk: "High", why: "Almost every screen assumes one harbour.", skills: ["triage"],
			tries: [{ when: "yesterday 09:30", state: "stopped", ended: "yesterday 09:41", reason: "you closed the issue", steps: [
				["09:30", "Triage", "Ready to build", "2m", 0.33, "This touches almost every screen."],
				["09:32", "Implement", "Stopped", "9m", 1.1, "The issue was closed, so the factory stopped here.", "bad"]] }] },
	],
};
