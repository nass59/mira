import { queuedSchema } from "@mira/contract/api";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PORT, request, startCore } from "./test-core.ts";

const LABELLED = JSON.stringify(
	["bug", "ready-for-agent", "factory"].map((name) => ({ name, color: "fff" })),
);

const issue = (number: number, more: object = {}) => ({
	number,
	title: `Title ${number}`,
	viewerDidAuthor: true,
	author: { login: "acme" },
	labels: { nodes: [] },
	...more,
});

// Every project has these open issues.
const answer = (open: object[]) => async () => {
	const none = { nodes: [] };

	return JSON.stringify({
		data: { repository: { open: { nodes: open }, closed: none, pullRequests: none } },
	});
};

const NOW = "2026-01-15T10:00:00.000Z";

// Your pull request that closes these issues of acme/shop, and a project of yours the factory never worked on.
const yours = async (issues: number[]) => {
	const owned = (nameWithOwner: string) => ({
		nameWithOwner,
		createdAt: NOW,
		pushedAt: new Date().toISOString(),
	});
	const pullRequest = (number: number) => ({
		number,
		title: "Mine",
		createdAt: NOW,
		headRefName: `mine-${number}`,
		additions: 1,
		deletions: 1,
		isDraft: false,
		mergeable: "MERGEABLE",
		reviewDecision: null,
		headRefOid: "a",
		statusCheckRollup: null,
		repository: { ...owned("acme/shop"), owner: { login: "acme" } },
		closingIssuesReferences: {
			nodes: issues.map((closes) => ({
				number: closes,
				repository: { nameWithOwner: "acme/shop" },
			})),
		},
		timelineItems: { nodes: [] },
	});

	return JSON.stringify({
		data: {
			viewer: {
				login: "acme",
				repositories: { nodes: [owned("acme/notes")] },
				pullRequests: { nodes: [pullRequest(45), pullRequest(44)] },
			},
		},
	});
};

// The core once GitHub answered. The factory started issue 7 of acme/shop, and GitHub answers each call with `reply`.
async function gitHub(open: object[], reply: () => string = () => LABELLED) {
	const calls: string[][] = [];
	const act = async (args: string[]) => {
		calls.push(args);

		return reply();
	};

	const core = startCore(answer(open), () => yours([8]), undefined, undefined, act);

	core.write("a", {
		ts: NOW,
		type: "delivery.started",
		project: "acme/shop",
		ticket: "7",
		branch: "factory/7-a",
	});

	const { backlogs } = await vi.waitFor(async () => {
		const snapshot = await core.snapshot();

		expect(snapshot.projects).toEqual(["acme/shop", "acme/notes"]);
		expect(snapshot.unread).toEqual([]);

		return snapshot;
	});
	const post = (path: string) => core.handler(request(path, {}, { method: "POST" }), PORT);

	return {
		calls,
		backlogs,
		send: async (path = "/queue/acme/shop/8") =>
			queuedSchema.parse(await (await post(path)).json()),
	};
}

const failing = (stderr: string) => () => {
	throw Object.assign(new Error(stderr), { stderr });
};

beforeEach(() => {
	vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("the issues to send to the factory", () => {
	it("are those it never started, in the projects it worked on", async () => {
		const { backlogs } = await gitHub([
			issue(9, { viewerDidAuthor: false, author: { login: "someone" } }),
			issue(8),
			issue(7),
			issue(6, { viewerDidAuthor: false, author: null }),
		]);

		expect(backlogs).toEqual([
			{
				project: "acme/shop",
				isCut: false,
				issues: [
					{ issue: "9", title: "Title 9", author: "someone", pullRequest: null },
					{ issue: "8", title: "Title 8", author: null, pullRequest: 45 },
					{ issue: "6", title: "Title 6", author: "ghost", pullRequest: null },
				],
			},
		]);
	});

	it("say when there may be older ones", async () => {
		const { backlogs } = await gitHub(Array.from({ length: 100 }, (_, index) => issue(index + 1)));

		expect(backlogs[0]?.isCut).toBe(true);
	});
});

describe("sending an issue to the factory", () => {
	it("only adds the two labels, in one call", async () => {
		const github = await gitHub([issue(8)]);

		expect(await github.send()).toEqual({ outcome: "queued" });
		expect(github.calls).toEqual([
			[
				"repos/acme/shop/issues/8/labels",
				"--raw-field",
				"labels[]=ready-for-agent",
				"--raw-field",
				"labels[]=factory",
				"--method",
				"POST",
			],
		]);
	});

	it.each([
		["the factory already started", "/queue/acme/shop/7"],
		["is not open", "/queue/acme/shop/99"],
		["is of a project the factory never worked on", "/queue/acme/notes/8"],
	])("does nothing for one that %s", async (_, path) => {
		const github = await gitHub([issue(8), issue(7)]);

		expect(await github.send(path)).toMatchObject({ outcome: "not_queued" });
		expect(github.calls).toEqual([]);
	});

	it("gives GitHub's reason when it refuses", async () => {
		const github = await gitHub([issue(8)], failing("gh: Must have write access. (HTTP 403)\n"));

		expect(await github.send()).toEqual({
			outcome: "not_queued",
			reason: "GitHub says: Must have write access.",
		});
	});

	it.each([
		["a timeout", failing("timeout")],
		["an answer without the labels", () => "[]"],
	])("does not know after %s", async (_, reply) => {
		const github = await gitHub([issue(8)], reply);

		expect(await github.send()).toEqual({ outcome: "unconfirmed" });
	});
});
