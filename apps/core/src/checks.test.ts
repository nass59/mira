import { checksSchema } from "@mira/contract/api";
import { describe, expect, it } from "vite-plus/test";
import { PORT, request, startCore } from "./test-core.ts";

const LOG = "https://github.com/acme/shop/actions/runs/1/job/2";

const run = (name: string, conclusion: string | null = "SUCCESS", more: object = {}) => ({
	__typename: "CheckRun",
	name,
	conclusion,
	startedAt: "2026-12-29T10:00:00Z",
	detailsUrl: LOG,
	checkSuite: { workflowRun: { event: "pull_request", workflow: { name: "CI" } } },
	...more,
});

const status = (context: string, state: string, targetUrl: string | null = null) => ({
	__typename: "StatusContext",
	context,
	state,
	targetUrl,
});

const get = (act: (args: string[]) => Promise<string>) =>
	startCore(undefined, undefined, undefined, undefined, act).handler(
		request("/checks/acme/shop/8"),
		PORT,
	);

// The core over a GitHub whose last commit has these.
async function ask(nodes: object[] | null, totalCount = nodes?.length) {
	const response = await get(async (args) => {
		expect(args).toEqual(expect.arrayContaining(["owner=acme", "name=shop"]));
		expect(args.join()).toContain("pullRequest(number: 8)");

		const statusCheckRollup = nodes === null ? null : { contexts: { totalCount, nodes } };
		const commits = { nodes: [{ commit: { statusCheckRollup } }] };

		return JSON.stringify({ data: { repository: { pullRequest: { commits } } } });
	});

	return checksSchema.parse(await response.json());
}

describe("the checks of a pull request", () => {
	it("name what failed first, with its log, then what runs", async () => {
		const { checks } = await ask([
			run("build"),
			run("deploy", "SKIPPED"),
			run("e2e", null),
			run("test", "FAILURE"),
		]);

		expect(checks).toEqual([
			{ name: "CI / test", state: "failed", url: LOG },
			{ name: "CI / e2e", state: "running", url: LOG },
			{ name: "CI / build", state: "passed", url: LOG },
			{ name: "CI / deploy", state: "skipped", url: LOG },
		]);
	});

	it.each(["TIMED_OUT", "CANCELLED", "ACTION_REQUIRED", "STARTUP_FAILURE", "SOMETHING_NEW"])(
		"never pass one that ended with %s",
		async (conclusion) => {
			expect((await ask([run("test", conclusion)])).checks).toMatchObject([{ state: "failed" }]);
		},
	);

	it("hold the statuses that services send, and the runs of other apps", async () => {
		const { checks } = await ask([
			status("Vercel", "ERROR", "https://vercel.com/acme"),
			status("CodeRabbit", "PENDING"),
			run("Preview Comments", "NEUTRAL", { checkSuite: { workflowRun: null } }),
		]);

		expect(checks).toEqual([
			{ name: "Vercel", state: "failed", url: "https://vercel.com/acme" },
			{ name: "CodeRabbit", state: "running", url: null },
			{ name: "Preview Comments", state: "skipped", url: LOG },
		]);
	});

	it("count one that ran again once, by its newest run", async () => {
		const found = await ask([
			run("lint", null, { startedAt: null }),
			run("lint", "FAILURE"),
			run("test", "FAILURE"),
			run("test", "SUCCESS", { startedAt: "2026-12-29T11:00:00Z" }),
		]);

		expect(found.total).toBe(2);
		expect(found.checks.map(({ state }) => state)).toEqual(["running", "passed"]);
	});

	it("keep one that runs for a push apart from one for the pull request", async () => {
		const forPush = { workflowRun: { event: "push", workflow: { name: "CI" } } };
		const { checks } = await ask([run("test", "FAILURE", { checkSuite: forPush }), run("test")]);

		expect(checks.map(({ state }) => state)).toEqual(["failed", "passed"]);
	});

	it.each(["http://ci.example.com", "javascript:alert(1)", "file:///etc/hosts", ""])(
		"never give the address %s",
		async (url) => {
			expect((await ask([status("ci", "FAILURE", url)])).checks).toMatchObject([{ url: null }]);
		},
	);

	it("say how many there are when GitHub gives only some", async () => {
		expect((await ask([run("test")], 130)).total).toBe(130);
	});

	it("are none when nothing runs on it", async () => {
		expect(await ask(null)).toEqual({ total: 0, checks: [] });
	});

	it("say when GitHub gave no answer", async () => {
		const response = await get(async () => {
			throw new Error("HTTP 502");
		});

		expect(response.status).toBe(502);
	});
});
