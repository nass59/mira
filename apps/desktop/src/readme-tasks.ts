import type { FactoryEvent, Log } from "@mira/contract/factory-log";
import type { FakeGitHub } from "./test-window.ts";

// Made-up projects, tasks, reports and costs for the README's screenshots, from the mock-up of Home.
const SHOP = "acme/atlas-shop";
const NOTES = "acme/field-notes";
const TIDES = "acme/tide-clock";

const MINUTE = 60_000;
const HOUR = 60;
const DAY = 24 * HOUR;
const MODEL = "claude-opus-5-6";

type Step = {
	stage: "triage" | "implement" | "review" | "pr";
	minutes: number;
	usd?: number;
	next?: string;
	report?: string;
	// What the agent does, spread over the step.
	actions?: [tool: string, summary: string][];
	skills?: string[];
	checksPass?: boolean;
	estimate?: { points: number; pointsWhy: string; risk: string; riskWhy: string };
	// Running, or cut short.
	isOpen?: boolean;
};

type MadeUpTry = {
	project: string;
	issue: number;
	// Minutes since it started.
	ago: number;
	// Its factory process still runs.
	isAlive?: boolean;
	steps: Step[];
	pullRequest?: number;
	outcome?: "done" | "needs_info" | "handed_back";
	// CI failed on its draft this many minutes after the end.
	ciFailedAfter?: number;
	mergedAfter?: number;
};

const EDITS: [string, string][] = [
	["Read", "CONTEXT.md"],
	["Edit", "src/index.ts"],
	["Write", "src/index.test.ts"],
	["Edit", "src/page.tsx"],
	["Bash", "bun run test"],
];

const triage = (report: string, usd: number, more: Partial<Step> = {}): Step => ({
	stage: "triage",
	minutes: 1,
	usd,
	next: "implement",
	report,
	skills: ["triage"],
	actions: [["Read", "CONTEXT.md"]],
	...more,
});

const implement = (
	minutes: number,
	usd: number,
	report: string,
	more: Partial<Step> = {},
): Step => ({
	stage: "implement",
	minutes,
	usd,
	next: "review",
	report,
	skills: ["tdd"],
	actions: EDITS,
	checksPass: true,
	...more,
});

const review = (minutes: number, usd: number, report: string, next = "pr"): Step => ({
	stage: "review",
	minutes,
	usd,
	next,
	report,
	skills: ["review"],
	actions: [["Bash", "git diff main"]],
});

const pr = (issue: number): Step => ({
	stage: "pr",
	minutes: 1,
	usd: 0.1,
	next: "end",
	report: `Closes #${issue}.`,
});

const TODAY: MadeUpTry[] = [
	{
		project: SHOP,
		issue: 91,
		ago: DAY,
		outcome: "handed_back",
		steps: [
			triage("Keep it in a cookie, so the first page is already right.", 0.2),
			implement(
				15,
				2.6,
				"Two tests expect prices in euros, and I can't tell if they are still wanted.",
				{
					next: "end",
					checksPass: false,
				},
			),
		],
	},
	{
		project: SHOP,
		issue: 84,
		ago: 5 * HOUR,
		outcome: "done",
		pullRequest: 88,
		mergedAfter: 70,
		steps: [
			triage("One page and its test.", 0.19),
			implement(8, 1.42, "The empty basket now links to the best sellers."),
			review(1, 0.61, "Nothing to change."),
			pr(84),
		],
	},
	{
		project: SHOP,
		issue: 87,
		ago: 150,
		outcome: "done",
		pullRequest: 93,
		steps: [
			triage("Both filters live in the address, so a filtered list can be shared.", 0.26, {
				estimate: {
					points: 3,
					pointsWhy: "One page and its query.",
					risk: "low",
					riskWhy: "Nothing is stored.",
				},
			}),
			implement(12, 3.05, "Size and colour filters work together and survive a reload.", {
				skills: ["ui-sdk", "tdd"],
			}),
			review(
				2,
				0.94,
				"One finding: choosing a colour goes back to page 1 only on the first click.",
				"implement",
			),
			implement(
				11,
				1.12,
				"Every filter change now goes back to page 1, with a test that fails without the fix.",
			),
			review(
				1,
				0.48,
				"The page number is fixed. The filters keep their order in the address, so two people who choose the same ones share one link.\n\n**To check by hand:** choose a colour on page 3, then use the back button.",
			),
			pr(87),
		],
	},
	{
		project: SHOP,
		issue: 91,
		ago: 95,
		outcome: "done",
		pullRequest: 97,
		ciFailedAfter: 10,
		steps: [
			implement(31, 2.18, "The currency is read once per request."),
			review(2, 0.71, "The cookie holds only the currency code."),
			pr(91),
		],
	},
	{
		project: NOTES,
		issue: 35,
		ago: 64,
		outcome: "needs_info",
		steps: [
			triage(
				"Which note wins when the same one changed on both computers? The issue doesn't say.\n\nI would keep both and mark the older one as a copy, since nothing is lost.",
				0.24,
				{ next: "end", minutes: 2 },
			),
		],
	},
	{
		project: TIDES,
		issue: 15,
		ago: 16,
		isAlive: true,
		steps: [
			triage("One function formats every height. Change it there.", 0.18),
			implement(12, 0.96, "Every height now has one decimal."),
			{ ...review(2, 0, ""), isOpen: true },
		],
	},
	{
		project: NOTES,
		issue: 37,
		ago: 9,
		isAlive: true,
		steps: [
			triage("The index skips code blocks on purpose. Remove that rule.", 0.21),
			{
				...implement(8, 0, "", { skills: ["tdd"] }),
				isOpen: true,
				actions: [
					["Read", "src/search/index.ts"],
					["Write", "src/search/index.test.ts"],
					["Edit", "src/search/index.ts"],
					["Edit", "src/search/words.ts"],
					["Bash", "bun run test src/search"],
				],
			},
		],
	},
];

// [project, issue, title, days ago, cost]
const MERGED: [string, number, string, number, number][] = [
	[SHOP, 52, "Show prices with the right decimals", 13, 4.2],
	[NOTES, 18, "Pin a note to the top", 12, 2.9],
	[SHOP, 57, "Zoom in on product photos", 11, 6.8],
	[NOTES, 21, "Undo a deleted note", 10, 3.1],
	[SHOP, 61, "Remember the last visited category", 9, 9.4],
	[TIDES, 3, "Use the phone's language for days", 9, 1.9],
	[SHOP, 66, "Load the product page faster", 8, 5.1],
	[NOTES, 24, "Drag notes between notebooks", 8, 4.6],
	[SHOP, 70, "Say when an item is back in stock", 7, 11.3],
	[TIDES, 5, "Dark colours at night", 7, 2.4],
	[SHOP, 73, "Fix the menu on small screens", 6, 7.2],
	[TIDES, 7, "Warn before a spring tide", 5, 3.3],
	[SHOP, 78, "Sort products by rating", 3, 8.6],
	[NOTES, 28, "Paste images into a note", 3, 5.2],
	[SHOP, 80, "Search as you type", 2, 6.3],
	[NOTES, 31, "Export a notebook as Markdown", 1, 4.8],
];

const mergedTry = ([project, issue, , days, usd]: (typeof MERGED)[number]): MadeUpTry => ({
	project,
	issue,
	ago: days * DAY + 3 * HOUR,
	outcome: "done",
	pullRequest: issue + 4,
	mergedAfter: 45,
	steps: [
		triage("Ready to build.", usd * 0.08),
		implement(14, usd * 0.68, "Built as the issue asks, with tests."),
		review(2, usd * 0.22, "Nothing to change."),
		pr(issue),
	],
});

// The logs the factory would have written, up to `now`. `pid` is a process that lives.
export const madeUpLogs = (now: number, pid: number): Log[] =>
	[...MERGED.map(mergedTry), ...TODAY]
		.map((aTry) => logOf(aTry, now, pid))
		// Mira reads the tries in the order of their ids.
		.map((log, index) => ({ ...log, id: `try-${String(index).padStart(2, "0")}` }));

function logOf(aTry: MadeUpTry, now: number, pid: number): Log {
	let at = now - aTry.ago * MINUTE;
	const after = (minutes: number) => new Date(at + minutes * MINUTE).toISOString();
	const events: FactoryEvent[] = [
		{
			ts: after(0),
			type: "delivery.started",
			project: aTry.project,
			ticket: String(aTry.issue),
			branch: `factory/${aTry.issue}-${aTry.ago}`,
			caps: { dayUsd: 50, deliveriesPerDay: 12 },
			...(aTry.isAlive && { pid }),
		},
	];

	for (const step of aTry.steps) {
		events.push(...eventsOf(step, after));
		at += step.minutes * MINUTE;
	}

	if (aTry.pullRequest !== undefined) {
		const draft = aTry.ciFailedAfter !== undefined;

		events.push({ ts: after(0), type: "pr.opened", number: aTry.pullRequest, draft });
	}

	if (aTry.outcome !== undefined) {
		events.push({ ts: after(0), type: "delivery.finished", outcome: aTry.outcome });
	}

	if (aTry.pullRequest !== undefined && aTry.ciFailedAfter === undefined) {
		events.push({ ts: after(0), type: "pr.ready" });
	}

	if (aTry.ciFailedAfter !== undefined) {
		events.push({ ts: after(aTry.ciFailedAfter), type: "ci.failed" });
	}

	if (aTry.mergedAfter !== undefined) {
		events.push({ ts: after(aTry.mergedAfter), type: "gate.decided", decision: "approved" });
	}

	return { id: "", events };
}

function eventsOf(step: Step, after: (minutes: number) => string): FactoryEvent[] {
	const { stage, minutes, actions = [], skills = [] } = step;
	const started: FactoryEvent[] = [
		{ ts: after(0), type: "run.started", stage, model: MODEL, skills },
		...actions.map(([tool, summary], index) => ({
			ts: after((minutes * (index + 0.95)) / actions.length),
			type: "run.activity" as const,
			tool,
			summary,
		})),
	];

	if (step.isOpen) {
		return started;
	}

	const finished: FactoryEvent = {
		ts: after(minutes),
		type: "run.finished",
		costUsd: step.usd ?? null,
		next: step.next ?? null,
		summary: step.report ?? null,
		...step.estimate,
	};

	if (step.checksPass === undefined) {
		return [...started, finished];
	}

	const checks = [
		{ check: "typecheck", ok: true },
		{ check: "test", ok: step.checksPass },
	];

	return [...started, finished, { ts: after(minutes), type: "checks.finished", checks }];
}

const QUEUED = ["factory", "ready-for-agent"];

const FILTERS = `@@ -12,6 +12,9 @@ export function filterProducts(products: Product[], chosen: Filters) {
 \treturn products.filter(
 \t\t(product) =>
-\t\t\tproduct.category === chosen.category,
+\t\t\tproduct.category === chosen.category &&
+\t\t\tmatches(product.sizes, chosen.size) &&
+\t\t\tmatches(product.colours, chosen.colour),
 \t);
 }`;

const mergedIn = (project: string) =>
	MERGED.filter(([of]) => of === project).map(([, number, title]) => ({ number, title }));

export const madeUpGitHub = (now: number): FakeGitHub => ({
	projects: {
		[SHOP]: {
			open: [
				{ number: 95, title: "Show delivery dates in the basket", labels: QUEUED },
				{ number: 91, title: "Remember the chosen currency" },
				{ number: 87, title: "Filter products by size and colour" },
			],
			closed: [{ number: 84, title: "Empty basket page says what to do next" }, ...mergedIn(SHOP)],
			pullRequests: [93, 97, 98],
			drafts: [97, 98],
			previews: { 93: "https://atlas-shop-93.example.com" },
			files: {
				93: [
					{
						filename: "src/filters.ts",
						sha: "a",
						status: "modified",
						additions: 3,
						deletions: 1,
						patch: FILTERS,
					},
					{
						filename: "src/filter-menu.tsx",
						sha: "b",
						status: "added",
						additions: 74,
						deletions: 0,
					},
					{
						filename: "src/filters.test.ts",
						sha: "c",
						status: "modified",
						additions: 41,
						deletions: 6,
					},
				],
				97: [
					{ filename: "src/currency.ts", sha: "d", status: "added", additions: 52, deletions: 0 },
				],
				98: [
					{ filename: "src/pay.tsx", sha: "e", status: "modified", additions: 113, deletions: 150 },
				],
			},
		},
		[NOTES]: {
			open: [
				{ number: 41, title: "Keyboard shortcuts for the notes list", labels: QUEUED },
				{ number: 37, title: "Search finds words inside code blocks" },
				{ number: 35, title: "Sync notes between two computers", labels: ["needs-info"] },
			],
			closed: mergedIn(NOTES),
			pullRequests: [44],
			files: {
				44: [
					{ filename: "src/keys.ts", sha: "f", status: "modified", additions: 24, deletions: 3 },
				],
			},
		},
		[TIDES]: {
			open: [{ number: 15, title: "Round tide heights to one decimal" }],
			closed: mergedIn(TIDES),
			pullRequests: [],
		},
	},
	yours: [
		// The factory's have your name too.
		{
			project: SHOP,
			number: 93,
			title: "Filter products by size and colour",
			branch: "factory/87-150",
			createdAt: new Date(now - 2 * HOUR * MINUTE).toISOString(),
		},
		{
			project: SHOP,
			number: 97,
			title: "Remember the chosen currency",
			branch: "factory/91-95",
			createdAt: new Date(now - HOUR * MINUTE).toISOString(),
			isDraft: true,
		},
		{
			project: NOTES,
			number: 44,
			title: "Keyboard shortcuts for the notes list",
			branch: "shortcuts",
			createdAt: new Date(now - 20 * MINUTE).toISOString(),
			issues: [41],
		},
		{
			project: SHOP,
			number: 98,
			title: "Move the checkout to the new payment form",
			branch: "payment-form",
			createdAt: new Date(now - DAY * MINUTE).toISOString(),
			isDraft: true,
			ci: "PENDING",
		},
	],
});
