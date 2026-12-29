import { mergedSchema, mergeOfferSchema } from "@mira/contract/api";
import { describe, expect, it, vi } from "vite-plus/test";
import { PORT, request, startCore } from "./test-core.ts";

const SEEN = "a".repeat(40);
const NEWER = "b".repeat(40);

const failure = (stderr: string) => Object.assign(new Error(stderr), { stderr });

// A pull request on GitHub, ready to be merged, in a project that allows every method.
function gitHub(pull: object = {}, project: object = {}) {
	const pullRequest = {
		state: "OPEN",
		isDraft: false,
		headRefOid: SEEN,
		baseRefName: "main",
		reviewDecision: null,
		mergeStateStatus: "CLEAN",
		isMergeQueueEnabled: false,
		baseRef: { refUpdateRule: null, rules: { nodes: [] } },
		...pull,
	};
	const repository = {
		viewerPermission: "ADMIN",
		viewerDefaultMergeMethod: "MERGE",
		mergeCommitAllowed: true,
		squashMergeAllowed: true,
		rebaseMergeAllowed: true,
		...project,
		pullRequest,
	};
	const merges: string[][] = [];
	const on = {
		read: () => {},
		merge: () => {
			pullRequest.state = "MERGED";
		},
	};

	async function act(args: string[]): Promise<string> {
		if (args[0] === "graphql") {
			on.read();

			return JSON.stringify({ data: { repository } });
		}

		merges.push(args);
		on.merge();

		return "{}";
	}

	const { handler } = startCore(undefined, undefined, undefined, undefined, act);
	const post = (body: unknown, headers = {}, path = "/merges/acme/shop/8") =>
		handler(request(path, headers, { method: "POST", body: JSON.stringify(body) }), PORT);

	return {
		pullRequest,
		merges,
		on,
		post,
		merge: async (method = "squash", head = SEEN) =>
			mergedSchema.parse(await (await post({ head, method })).json()),
		offer: async () =>
			mergeOfferSchema.parse(await (await handler(request("/merges/acme/shop/8"), PORT)).json()),
	};
}

const rules = (...found: object[]) => ({
	baseRef: { refUpdateRule: null, rules: { nodes: found } },
});

const failOnce = (github: ReturnType<typeof gitHub>, call: "read" | "merge", error: Error) => {
	const before = github.on[call];

	vi.spyOn(console, "error").mockImplementation(() => {});
	github.on[call] = () => {
		github.on[call] = before;

		throw error;
	};
};

describe("the offer to merge a pull request", () => {
	it("has your usual method", async () => {
		expect(await gitHub().offer()).toEqual({ base: "main", method: "merge", blocker: null });
	});

	it.each([
		["the project's settings", {}, { mergeCommitAllowed: false }, "squash"],
		[
			"a rule about pull requests",
			rules({ type: "PULL_REQUEST", parameters: { allowedMergeMethods: ["REBASE"] } }),
			{},
			"rebase",
		],
		[
			"a rule for a linear history",
			rules({ type: "REQUIRED_LINEAR_HISTORY", parameters: null }),
			{},
			"squash",
		],
		[
			"a protected branch",
			{ baseRef: { refUpdateRule: { requiresLinearHistory: true }, rules: null } },
			{},
			"squash",
		],
	])("has another one when %s forbids it", async (_, pull, project, method) => {
		expect(await gitHub(pull, project).offer()).toMatchObject({ method, blocker: null });
	});
});

describe("merging a pull request", () => {
	it("names the commit you saw", async () => {
		const github = gitHub();

		expect(await github.merge()).toEqual({ outcome: "merged" });
		expect(github.merges).toEqual([
			[
				"repos/acme/shop/pulls/8/merge",
				"--raw-field",
				`sha=${SEEN}`,
				"--raw-field",
				"merge_method=squash",
				"--method",
				"PUT",
			],
		]);
	});

	// GitHub would let an admin through.
	it.each([
		[{ headRefOid: NEWER }, {}, "new commit"],
		[{ mergeStateStatus: "BLOCKED" }, {}, "rules"],
		[{ mergeStateStatus: "BEHIND" }, {}, "up to date"],
		[{ mergeStateStatus: "DIRTY" }, {}, "conflicts"],
		[{ mergeStateStatus: "UNSTABLE" }, {}, "checks"],
		[{ mergeStateStatus: "UNKNOWN" }, {}, "working out"],
		[{ mergeStateStatus: "SOMETHING_NEW" }, {}, "working out"],
		[{ isDraft: true }, {}, "draft"],
		[{ isMergeQueueEnabled: true }, {}, "queue"],
		[{ reviewDecision: "CHANGES_REQUESTED" }, {}, "review"],
		[{ state: "CLOSED" }, {}, "closed"],
		[{}, { viewerPermission: "READ" }, "not allowed"],
		[{}, { squashMergeAllowed: false }, "no longer allows"],
	])("is refused, without asking GitHub to, for %o %o", async (pull, project, reason) => {
		const github = gitHub(pull, project);

		expect(await github.merge()).toEqual({
			outcome: "not_merged",
			reason: expect.stringContaining(reason),
		});
		expect(github.merges).toEqual([]);
	});

	it("merges once for a double click, or when you ask again", async () => {
		const github = gitHub();
		const merged = { outcome: "merged" };

		expect(await Promise.all([github.merge(), github.merge()])).toEqual([merged, merged]);

		// GitHub may take a moment to say so.
		github.pullRequest.state = "OPEN";

		expect(await github.merge()).toEqual(merged);
		expect(github.merges).toHaveLength(1);
	});

	it("says that nothing was merged when GitHub can't be read, then merges on a retry", async () => {
		const github = gitHub();

		failOnce(github, "read", new Error("HTTP 502"));

		expect(await github.merge()).toMatchObject({ outcome: "not_merged" });
		expect(github.merges).toEqual([]);
		expect(await github.merge()).toEqual({ outcome: "merged" });
	});

	it("gives GitHub's reason when it refuses", async () => {
		const github = gitHub();

		failOnce(github, "merge", failure("gh: Rule violations found\n\nSign it. (HTTP 405)\n"));

		expect(await github.merge()).toEqual({
			outcome: "not_merged",
			reason: "GitHub says: Rule violations found\n\nSign it.",
		});
	});

	it("says so when a commit arrives just before the merge", async () => {
		const github = gitHub();

		vi.spyOn(console, "error").mockImplementation(() => {});
		github.on.merge = () => {
			github.pullRequest.headRefOid = NEWER;

			throw failure("gh: Head branch was modified. (HTTP 409)");
		};

		expect(await github.merge()).toMatchObject({
			reason: expect.stringContaining("new commit"),
		});
	});

	it("does not claim to know after a timeout, and a retry finds the merge", async () => {
		const github = gitHub();

		failOnce(github, "merge", new Error("timeout"));

		expect(await github.merge()).toEqual({ outcome: "unconfirmed" });

		github.pullRequest.state = "MERGED";

		expect(await github.merge()).toEqual({ outcome: "merged" });
		expect(github.merges).toHaveLength(1);
	});

	it("finds a merge that arrived though its call failed", async () => {
		const github = gitHub();

		vi.spyOn(console, "error").mockImplementation(() => {});
		github.on.merge = () => {
			github.pullRequest.state = "MERGED";

			throw failure("gh: Bad gateway (HTTP 502)");
		};

		expect(await github.merge()).toEqual({ outcome: "merged" });
	});

	it("refuses a call without a full commit or a known method, and a wrong origin", async () => {
		const github = gitHub();
		const good = { head: SEEN, method: "squash" };

		expect((await github.post({ ...good, head: "" })).status).toBe(400);
		expect((await github.post({ ...good, method: "admin" })).status).toBe(400);
		expect((await github.post(good, { origin: "https://evil.example" })).status).toBe(403);
		expect((await github.post(good, { authorization: "" })).status).toBe(401);
		expect((await github.post(good, {}, "/changes/acme/shop/8")).status).toBe(404);
		expect(github.merges).toEqual([]);
	});
});
