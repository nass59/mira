import { logSchema } from "@mira/contract/factory-log";
import { describe, expect, it, vi } from "vite-plus/test";
import { PID, PORT, request, startCore } from "./test-core.ts";

const ts = (minute: number) => new Date(Date.UTC(2026, 0, 15, 10, minute)).toISOString();

type Issue = { number: number; title: string; labels: string[] };

// An open pull request, ready for review unless told otherwise.
const openPullRequest = (number: number, more: object = {}) => ({
	number,
	isDraft: false,
	mergeable: "MERGEABLE",
	reviewDecision: null,
	headRefOid: `commit-${number}`,
	statusCheckRollup: null as { state: string } | null,
	...more,
});

// GitHub's answer for one project.
const answer = (open: Issue[], pullRequests: (number | object)[] = [], closed: object[] = []) =>
	JSON.stringify({
		data: {
			repository: {
				open: {
					nodes: open.map((issue) => ({
						viewerDidAuthor: true,
						author: { login: "acme" },
						...issue,
						labels: { nodes: issue.labels.map((name) => ({ name })) },
					})),
				},
				closed: { nodes: closed },
				pullRequests: {
					nodes: pullRequests.map((one) => (typeof one === "number" ? openPullRequest(one) : one)),
				},
			},
		},
	});

const issue = (number: number, ...labels: string[]): Issue => ({
	number,
	title: `Title ${number}`,
	labels,
});

// One try at issue `ticket`, which ended with `outcome`, or still runs without one.
function tried(ticket: number, outcome?: string, pullRequest?: number): object[] {
	const events: object[] = [
		{
			ts: ts(0),
			type: "delivery.started",
			project: "acme/shop",
			ticket: String(ticket),
			branch: `factory/${ticket}-${crypto.randomUUID()}`,
			pid: PID,
		},
	];

	if (pullRequest !== undefined) {
		events.push({ ts: ts(8), type: "pr.opened", number: pullRequest });
	}

	if (outcome !== undefined) {
		events.push({ ts: ts(9), type: "delivery.finished", outcome });
	}

	return events;
}

type Core = ReturnType<typeof startCore>;

// The first read only asks GitHub; its answer is in a later one.
async function answered(core: Core) {
	return vi.waitFor(async () => {
		const snapshot = await core.snapshot();

		expect(snapshot.unread).toEqual([]);

		return snapshot;
	});
}

const waiting = ({ tries }: Awaited<ReturnType<Core["snapshot"]>>) =>
	tries.filter((aTry) => aTry.needsYou).map((aTry) => aTry.issue);

type State = "OPEN" | "MERGED" | "CLOSED";

// GitHub's answer for a project whose asked branches each have pull request 11, in that state.
const decided = (state: State) => async (_project: string, branches: string[]) => {
	const { data } = JSON.parse(answer([], state === "OPEN" ? [11] : []));
	const closedAt = state === "OPEN" ? null : ts(30);

	branches.forEach((headRefName, index) => {
		data.repository[`branch${index}`] = {
			nodes: [{ number: 11, headRefName, state, closedAt }],
		};
	});

	return JSON.stringify({ data });
};

describe("a pull request decided while the factory was off", () => {
	it.each([
		{ github: "MERGED" as const, state: "merged" },
		{ github: "CLOSED" as const, state: "closed" },
	])("shows as $state and stops waiting", async ({ github, state }) => {
		const core = startCore(decided(github));

		core.write("a", ...tried(1, "done", 11));

		const { tries } = await answered(core);

		expect(tries).toMatchObject([{ state, decidedAt: ts(30), needsYou: false }]);
	});

	it("waits for you while it is open", async () => {
		const core = startCore(decided("OPEN"));

		core.write("a", ...tried(1, "done", 11));

		expect((await answered(core)).tries).toMatchObject([{ state: "review", needsYou: true }]);
	});

	it("goes by the log without an answer from GitHub", async () => {
		const core = startCore(() => Promise.reject(new Error("offline")));

		core.write("a", ...tried(1, "done", 11));

		expect((await core.snapshot()).tries).toMatchObject([{ state: "review", needsYou: true }]);
	});

	it("also settles its change round, and a try cut short before it logged the pull request", async () => {
		const core = startCore(decided("MERGED"));
		const opener = tried(1, "done", 11);

		core.write("a", ...opener);
		core.write("b", ...opener.slice(0, 1), {
			ts: ts(20),
			type: "delivery.finished",
			outcome: "done",
		});
		core.write("c", ...tried(2));
		// A second round, cut short.
		core.write("d", ...opener.slice(0, 1));
		core.alive.clear();

		expect((await answered(core)).tries).toMatchObject([
			{ id: "a", state: "merged", pullRequest: 11 },
			{ id: "b", state: "merged", pullRequest: 11 },
			{ id: "c", state: "merged", pullRequest: 11 },
			{ id: "d", state: "merged", pullRequest: 11 },
		]);
	});

	it.each(["handed_back", "failed"])("settles a change round that ended as %s", async (outcome) => {
		const core = startCore(decided("CLOSED"));
		const opener = tried(1, "done", 11);

		core.write("a", ...opener);
		core.write("b", ...opener.slice(0, 1), { ts: ts(20), type: "delivery.finished", outcome });

		expect((await answered(core)).tries).toMatchObject([
			{ id: "a", state: "closed" },
			{ id: "b", state: "closed", needsYou: false },
		]);
	});

	it("is merged on GitHub though the log says closed, and not asked about once the log says merged", async () => {
		const ask = vi.fn(decided("MERGED"));
		const core = startCore(ask);

		core.write("a", ...tried(1, "done", 11), {
			ts: ts(20),
			type: "gate.decided",
			decision: "abandoned",
		});
		core.write("b", ...tried(2, "done", 12), {
			ts: ts(20),
			type: "gate.decided",
			decision: "approved",
		});

		expect((await answered(core)).tries).toMatchObject([
			{ state: "merged", decidedAt: ts(30) },
			{ state: "merged", decidedAt: ts(20) },
		]);
		expect(ask.mock.calls[0]?.[1]).toEqual([expect.stringMatching("^factory/1-")]);
	});

	it("is in the logs World replays", async () => {
		const core = startCore(decided("MERGED"));
		const now = new Date().toISOString();

		core.write("a", ...tried(1, "done", 11), { ts: now, type: "pr.ready" });
		await answered(core);

		const response = await core.handler(request("/recent"), PORT);
		const [log] = logSchema.array().parse(await response.json());

		expect(log?.events.at(-1)).toMatchObject({ type: "gate.decided", decision: "approved" });
	});
});

const CI = (state: string) => ({ statusCheckRollup: { state } });
const CONFLICT = { mergeable: "CONFLICTING" };
const CHANGES = { reviewDecision: "CHANGES_REQUESTED" };

const STANDINGS = [
	{ github: {}, state: "review", waits: true },
	{ github: CI("SUCCESS"), state: "review", waits: true },
	{ github: { ...CI("PENDING") }, state: "ci", waits: false },
	{ github: { ...CI("FAILURE"), ...CHANGES }, state: "ci_failed", waits: true },
	{ github: { ...CI("FAILURE"), ...CHANGES, ...CONFLICT }, state: "conflict", waits: true },
	{ github: { ...CI("PENDING"), ...CHANGES }, state: "changes_requested", waits: true },
	{ github: { ...CI("SUCCESS"), mergeable: "UNKNOWN" }, state: "review", waits: true },
];

describe("an open pull request of the factory", () => {
	it.each(STANDINGS)("is in $state when GitHub says $github", async ({ github, state, waits }) => {
		const core = startCore(async () => answer([], [openPullRequest(11, github)]));

		core.write("a", ...tried(1, "done", 11));

		expect((await answered(core)).tries).toMatchObject([{ state, needsYou: waits }]);
	});

	it("goes by the log while it is a draft, and by GitHub once you made it ready", async () => {
		let github: object = { isDraft: true, ...CI("FAILURE"), ...CONFLICT };
		const core = startCore(async () => answer([], [openPullRequest(11, github)]));

		core.write(
			"a",
			...tried(1),
			{ ts: ts(8), type: "pr.opened", number: 11, draft: true },
			{ ts: ts(9), type: "delivery.finished", outcome: "done" },
		);

		expect((await answered(core)).tries).toMatchObject([{ state: "ci", needsYou: false }]);

		github = CI("SUCCESS");
		await vi.waitFor(async () => {
			expect((await core.snapshot()).tries).toMatchObject([{ state: "review", needsYou: true }]);
		});
	});

	it("keeps its conflict while GitHub works it out again, until a new commit", async () => {
		let github: object = CONFLICT;
		const ask = vi.fn(async () => answer([], [openPullRequest(11, github)]));
		const core = startCore(ask);
		const stateAfter = async (next: object) => {
			github = next;
			ask.mockClear();
			// The third call starts once the second one's answer is in.
			await vi.waitFor(async () => {
				await core.snapshot();
				expect(ask.mock.calls.length).toBeGreaterThan(2);
			});

			return (await core.snapshot()).tries[0]?.state;
		};

		core.write("a", ...tried(1, "done", 11));

		expect(await stateAfter(CONFLICT)).toBe("conflict");
		expect(await stateAfter({ mergeable: "UNKNOWN" })).toBe("conflict");
		expect(await stateAfter({ mergeable: "UNKNOWN", headRefOid: "newer" })).toBe("review");
	});

	it("waits for CI after a change round, until GitHub answers about the new commit", async () => {
		const core = startCore(async () => answer([], [openPullRequest(11, CHANGES)]));
		const opener = tried(1, "done", 11);
		const endedAt = new Date(Date.now() + 300).toISOString();

		core.write("a", ...opener);
		core.write("b", ...opener.slice(0, 1), {
			ts: endedAt,
			type: "delivery.finished",
			outcome: "done",
		});

		expect((await answered(core)).tries[1]).toMatchObject({ state: "ci", needsYou: false });

		await vi.waitFor(async () => {
			expect((await core.snapshot()).tries[1]).toMatchObject({
				state: "changes_requested",
				needsYou: true,
			});
		});
	});
});

describe("tries with GitHub", () => {
	it("gives each try its issue's title, open or closed", async () => {
		const core = startCore(async () =>
			answer([issue(1)], [], [{ number: 2, title: "Closed one" }]),
		);

		core.write("a", ...tried(1));
		core.write("b", ...tried(2, "done", 5));
		core.write("c", ...tried(3));

		const { tries } = await answered(core);

		expect(tries.map((aTry) => aTry.title)).toEqual(["Title 1", "Closed one", null]);
	});

	it("waits for you on an open pull request, a question, a hand-back and a failure", async () => {
		const open = [
			issue(1),
			issue(2, "needs-info"),
			issue(3, "ready-for-human"),
			issue(4),
			issue(5),
		];
		const core = startCore(async () => answer(open, [11]));

		core.write("a", ...tried(1, "done", 11));
		core.write("b", ...tried(2, "needs_info"));
		core.write("c", ...tried(3, "handed_back"));
		core.write("d", ...tried(4, "failed"));
		core.write("e", ...tried(5, "stopped"));

		expect(waiting(await answered(core))).toEqual(["1", "2", "3", "4"]);
	});

	it("stops waiting once you merged, answered, took over or closed the issue", async () => {
		const core = startCore(async () => answer([issue(1), issue(2), issue(3)]));

		core.write("a", ...tried(1, "done", 11));
		core.write("b", ...tried(2, "needs_info"));
		core.write("c", ...tried(3, "handed_back"));
		core.write("d", ...tried(4, "failed"));

		expect(waiting(await answered(core))).toEqual([]);
	});

	it("waits for you on a draft whose CI failed, while it is open", async () => {
		const core = startCore(async () => answer([issue(1), issue(2)], [11]));
		const draft = (ticket: number, number: number) => [
			...tried(ticket),
			{ ts: ts(8), type: "pr.opened", number, draft: true },
			{ ts: ts(9), type: "delivery.finished", outcome: "done" },
			{ ts: ts(12), type: "ci.failed", number },
		];

		core.write("a", ...draft(1, 11));
		core.write("b", ...draft(2, 12));

		expect(waiting(await answered(core))).toEqual(["1"]);
	});

	it("waits for you on an interrupted try, until its issue closes or a new try starts", async () => {
		let open = [issue(1), issue(2)];
		const core = startCore(async () => answer(open));

		core.write("a", ...tried(1));
		core.write("b", ...tried(2));
		core.alive.clear();

		expect(waiting(await answered(core))).toEqual(["1", "2"]);

		open = [issue(1)];
		await vi.waitFor(async () => expect(waiting(await core.snapshot())).toEqual(["1"]));

		core.write("c", ...tried(1, "stopped"));

		expect(waiting(await core.snapshot())).toEqual([]);
	});

	it("asks nothing about a split issue, unless it has the label for a question", async () => {
		const ready = ["ready-for-agent", "factory"];
		const closed = [{ number: 8, title: "Title 8" }];
		// GitHub still gives 1 the labels it started with, just after its split.
		const open = [issue(1, ...ready), issue(2, "needs-info"), issue(9)];
		const core = startCore(async () => answer(open, [], closed));
		const split = (ticket: number) => {
			const [start, end] = tried(ticket, "needs_info");

			return [start!, { ts: ts(5), type: "slices.created", tickets: ["8", "9"] }, end!];
		};

		const justNow = new Date(Date.now() + 60_000).toISOString();

		core.write("a", ...split(1).slice(0, 2), { ...split(1)[2], ts: justNow });
		core.write("b", ...split(2));

		const snapshot = await answered(core);

		expect(waiting(snapshot)).toEqual(["2"]);
		expect(snapshot.tries.map(({ state }) => state)).toEqual(["split", "needs_info"]);
		expect(snapshot.queue).toEqual([]);
		expect(snapshot.tries[0]?.splitInto).toEqual([
			{ issue: "8", title: "Title 8", isClosed: true },
			{ issue: "9", title: "Title 9", isClosed: false },
		]);
	});

	it("queues a split issue again once you gave it the labels back", async () => {
		const core = startCore(async () => answer([issue(1, "ready-for-agent", "factory")]));
		const [start, end] = tried(1, "needs_info");

		core.write("a", start!, { ts: ts(5), type: "slices.created", tickets: ["8"] }, end!);

		const snapshot = await answered(core);

		expect(waiting(snapshot)).toEqual([]);
		expect(snapshot.queue.map((queued) => queued.issue)).toEqual(["1"]);
	});

	it("stops waiting on a try once a new one of the same issue started", async () => {
		const core = startCore(async () => answer([issue(2, "needs-info")]));

		core.write("a", ...tried(2, "needs_info"));
		core.write("b", ...tried(2));

		expect(waiting(await answered(core))).toEqual([]);
	});

	it("queues the issues with both labels that the factory would start, newest first", async () => {
		const ready = ["ready-for-agent", "factory"];
		const open = [
			issue(9, ...ready),
			issue(8, "ready-for-agent"),
			issue(7, ...ready),
			issue(6, ...ready),
			issue(5, ...ready),
			issue(4, ...ready),
		];
		const core = startCore(async () => answer(open));

		core.write("a", ...tried(7));
		core.write("b", ...tried(6, "done", 11));
		core.write("c", ...tried(5, "stopped"));
		core.write("d", ...tried(4, "failed"));

		const snapshot = await answered(core);

		expect(snapshot.queue.map((queued) => queued.issue)).toEqual(["9", "5"]);
		// It has the labels, and would start again by itself, but a failure is worth a look first.
		expect(waiting(snapshot)).toEqual(["4"]);
	});

	it("goes by the logs while GitHub can't be read, says why, and recovers", async () => {
		let online = false;
		const core = startCore(async () => {
			if (!online) {
				throw new Error("offline");
			}

			return answer([]);
		});

		core.write("a", ...tried(1, "done", 11));
		core.write("b", { ...tried(1)[0], project: "acme/notes" });

		await vi.waitFor(async () => {
			const { github, problems, unread, tries } = await core.snapshot();

			expect(github).toMatchObject({
				answeredAt: null,
				unanswered: ["acme/shop", "acme/notes"],
				problem: { command: "gh auth status" },
			});
			expect(problems).toEqual([]);
			expect(unread).toEqual(["acme/shop", "acme/notes"]);
			expect(tries[0]?.needsYou).toBe(true);
		});

		online = true;

		await vi.waitFor(async () => {
			const { github, unread, tries } = await core.snapshot();

			expect(github).toMatchObject({ unanswered: [], problem: null });
			expect(github.answeredAt).not.toBeNull();
			expect(unread).toEqual([]);
			expect(tries[0]?.needsYou).toBe(false);
		});
	});

	it("is only as fresh as the project silent the longest, and keeps what GitHub last said", async () => {
		let online = true;
		const core = startCore(async (project) => {
			if (!online && project === "acme/shop") {
				throw new Error("offline");
			}

			return answer([issue(1)]);
		});

		core.write("a", ...tried(1));
		core.write("b", { ...tried(1)[0], project: "acme/notes" });
		await answered(core);
		online = false;

		const failed = await vi.waitFor(async () => {
			const snapshot = await core.snapshot();

			expect(snapshot.github.problem).not.toBeNull();

			return snapshot;
		});

		await new Promise((resolve) => setTimeout(resolve, 50));

		const later = await core.snapshot();

		expect(later.github.answeredAt).toBe(failed.github.answeredAt);
		expect(later.tries[0]?.title).toBe("Title 1");
	});

	it.each([
		[{ code: "ENOENT" }, "no_gh", "brew install gh"],
		[{ code: 4 }, "signed_out", "gh auth login"],
		[{ code: 1, stderr: "gh: Bad credentials (HTTP 401)" }, "signed_out", "gh auth login"],
	])("gives the command that fixes gh failing with %o", async (failure, kind, command) => {
		const core = startCore(() => Promise.reject(Object.assign(new Error("gh"), failure)));

		core.write("a", ...tried(1));

		await vi.waitFor(async () => {
			expect((await core.snapshot()).github.problem).toMatchObject({ kind, command });
		});
	});

	it("takes not knowing a project as an answer, and lists it as unread", async () => {
		const stdout = '{"data":{"repository":null},"errors":[{"type":"NOT_FOUND"}]}';
		const core = startCore(() =>
			Promise.reject(Object.assign(new Error("gh"), { code: 1, stdout })),
		);

		core.write("a", ...tried(1));

		await vi.waitFor(async () => {
			const { github, unread } = await core.snapshot();

			expect(github).toMatchObject({ unanswered: [], problem: null });
			expect(github.answeredAt).not.toBeNull();
			expect(unread).toEqual(["acme/shop"]);
		});
	});
});

describe("your projects", () => {
	const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60_000).toISOString();
	const owned = (name: string, created: number, pushed: number | null) => ({
		nameWithOwner: `acme/${name}`,
		createdAt: daysAgo(created),
		pushedAt: pushed === null ? null : daysAgo(pushed),
	});

	type Owned = ReturnType<typeof owned>;

	const projectsAnswer = (repositories: Owned[], pullRequests: object[] = []) =>
		JSON.stringify({
			data: {
				viewer: {
					login: "acme",
					repositories: { nodes: repositories },
					pullRequests: { nodes: pullRequests },
				},
			},
		});

	const pullRequest = (more: object = {}, repository: Owned = owned("shop", 9, 1)) => ({
		...openPullRequest(44),
		title: "Add shortcuts",
		createdAt: ts(1),
		headRefName: "shortcuts",
		additions: 113,
		deletions: 150,
		repository: { ...repository, owner: { login: repository.nameWithOwner.split("/")[0] } },
		statusCheckRollup: { state: "SUCCESS" },
		closingIssuesReferences: { nodes: [] },
		timelineItems: { nodes: [] },
		...more,
	});

	// What Mira shows of these pull requests, over the log of one try.
	async function outsideOf(pullRequests: object[], log = tried(1)) {
		const core = startCore(
			async () => answer([]),
			async () => projectsAnswer([owned("shop", 9, 1)], pullRequests),
		);

		core.write("a", ...log);

		return vi.waitFor(async () => {
			const { github, outside } = await core.snapshot();

			expect(github.answeredAt).not.toBeNull();

			return outside;
		});
	}

	it("show your own pull requests, with the issues they close and their CI", async () => {
		const closes = (...issues: [number, string][]) => ({
			closingIssuesReferences: {
				nodes: issues.map(([number, nameWithOwner]) => ({ number, repository: { nameWithOwner } })),
			},
		});
		const found = await outsideOf([
			pullRequest({
				...closes([41, "acme/shop"], [5, "acme/other"], [42, "acme/shop"]),
				timelineItems: { nodes: [{ createdAt: ts(9) }] },
			}),
			pullRequest({
				...closes([5, "acme/other"]),
				number: 45,
				isDraft: true,
				statusCheckRollup: null,
				// It was ready before it became a draft again.
				timelineItems: { nodes: [{ createdAt: ts(9) }] },
			}),
			pullRequest({ number: 46, statusCheckRollup: { state: "ERROR" } }),
		]);

		expect(found).toEqual([
			{
				project: "acme/shop",
				pullRequest: 44,
				title: "Add shortcuts",
				issues: ["41", "42"],
				ci: "passed",
				state: "review",
				lines: { added: 113, removed: 150 },
				since: ts(9),
			},
			expect.objectContaining({ issues: [], ci: null, state: "draft", since: ts(1) }),
			expect.objectContaining({ ci: "failed", state: "ci_failed", since: ts(1) }),
		]);
	});

	it.each(STANDINGS)("show one in $state when GitHub says $github", async ({ github, state }) => {
		expect(await outsideOf([pullRequest({ statusCheckRollup: null, ...github })])).toMatchObject([
			{ state },
		]);
	});

	it("leave out the factory's pull requests, also one its log does not have yet", async () => {
		const log = tried(1);
		const [started] = log;

		// Safe: `tried` starts each log with a branch.
		const { branch } = started as { branch: string };

		expect(await outsideOf([pullRequest({ headRefName: branch })], log)).toEqual([]);
	});

	it("give the factory's their size, until they are not open any more", async () => {
		let open = [44];
		const core = startCore(
			async () => answer([], open),
			async () => projectsAnswer([owned("shop", 9, 1)], [pullRequest()]),
		);

		core.write("a", ...tried(1, "done", 44));
		core.write("b", ...tried(2, "failed"));

		await vi.waitFor(async () =>
			expect((await core.snapshot()).tries).toMatchObject([
				{ lines: { added: 113, removed: 150 } },
				{ lines: null },
			]),
		);

		open = [];

		await vi.waitFor(async () =>
			expect((await core.snapshot()).tries[0]).toMatchObject({ pullRequest: 44, lines: null }),
		);
	});

	it("leave out your pull requests to projects of others", async () => {
		const other = { ...owned("site", 9, 1), nameWithOwner: "someone/site" };

		expect(await outsideOf([pullRequest({}, other)])).toEqual([]);
	});

	it("are those the factory worked on, those with a recent push, and those with your pull request", async () => {
		const old = owned("old", 900, 400);
		const core = startCore(
			async () => answer([]),
			async () =>
				projectsAnswer(
					[
						owned("new", 5, 1),
						owned("site", 90, 29),
						owned("quiet", 99, 31),
						old,
						owned("empty", 2, null),
						owned("shop", 999, 0),
					],
					[pullRequest({}, old)],
				),
		);

		core.write("a", ...tried(1));

		await vi.waitFor(async () => {
			// The one the factory worked on, then the others by age, whichever had the last push.
			expect((await core.snapshot()).projects).toEqual([
				"acme/shop",
				"acme/old",
				"acme/site",
				"acme/new",
			]);
		});
	});

	it("queue their labelled issues, though the factory never ran there", async () => {
		const core = startCore(
			async () => answer([issue(3, "ready-for-agent", "factory")]),
			async () => projectsAnswer([owned("notes", 9, 1)]),
		);

		await vi.waitFor(async () => {
			expect((await core.snapshot()).queue).toEqual([
				{ project: "acme/notes", issue: "3", title: "Title 3" },
			]);
		});
	});

	it("each need an answer before GitHub counts as checked", async () => {
		const core = startCore(
			async (project) => {
				if (project === "acme/notes") {
					throw new Error("offline");
				}

				return answer([]);
			},
			async () => projectsAnswer([owned("notes", 9, 1)]),
		);

		core.write("a", ...tried(1));

		await vi.waitFor(async () => {
			expect((await core.snapshot()).github).toMatchObject({
				answeredAt: null,
				unanswered: ["acme/notes"],
				problem: { command: "gh auth status" },
			});
		});
	});

	it("leave GitHub unchecked while their list is unknown, as one may be missing", async () => {
		const core = startCore(
			async () => answer([]),
			() => Promise.reject(new Error("offline")),
		);

		core.write("a", ...tried(1));

		const { github, projects } = await answered(core);

		expect(projects).toEqual(["acme/shop"]);
		expect(github).toMatchObject({
			answeredAt: null,
			unanswered: [],
			problem: { command: "gh auth status" },
		});
	});

	it("stay when their list can't be read again, which GitHub's age then shows", async () => {
		let online = true;
		const core = startCore(
			async () => answer([]),
			async () => {
				if (!online) {
					throw new Error("offline");
				}

				return projectsAnswer([owned("notes", 9, 1)]);
			},
		);

		await vi.waitFor(async () => {
			expect((await core.snapshot()).github.answeredAt).not.toBeNull();
			expect((await core.snapshot()).projects).toEqual(["acme/notes"]);
		});
		online = false;

		const failed = await vi.waitFor(async () => {
			const snapshot = await core.snapshot();

			expect(snapshot.github.problem).not.toBeNull();

			return snapshot;
		});

		await new Promise((resolve) => setTimeout(resolve, 50));

		const later = await core.snapshot();

		expect(later.projects).toEqual(["acme/notes"]);
		expect(later.github.answeredAt).toBe(failed.github.answeredAt);
	});
});
