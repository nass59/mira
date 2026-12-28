import { previewsSchema } from "@mira/contract/api";
import { describe, expect, it } from "vite-plus/test";
import { PORT, request, startCore } from "./test-core.ts";

const URL = "https://shop-1.example.com";

const deployment = (environment: string | null, state = "ACTIVE", environmentUrl = URL) => ({
	environment,
	state,
	latestStatus: { environmentUrl },
});

// The core over a GitHub whose pull request has these deployments, newest first.
async function ask(deployments: object[], state = "OPEN") {
	const { handler } = startCore(undefined, undefined, undefined, async (project, pullRequest) => {
		expect([project, pullRequest]).toEqual(["acme/shop", 8]);

		const commits = { nodes: [{ commit: { deployments: { nodes: deployments } } }] };

		return JSON.stringify({ data: { repository: { pullRequest: { state, commits } } } });
	});
	const response = await handler(request("/previews/acme/shop/8"), PORT);

	return previewsSchema.parse(await response.json());
}

describe("the previews of a pull request", () => {
	it("gives the address of the newest one", async () => {
		const found = await ask([
			deployment("Preview", "ACTIVE", "https://new.example.com"),
			deployment("Preview", "ACTIVE", "https://old.example.com"),
		]);

		expect(found).toEqual([{ name: "Preview", state: "ready", url: "https://new.example.com" }]);
	});

	it.each([
		["PENDING", "building"],
		["QUEUED", "building"],
		["IN_PROGRESS", "building"],
		["FAILURE", "failed"],
		["ERROR", "failed"],
		["ABANDONED", "failed"],
	])("says of one that is %s that it is %s, and offers no older one", async (said, state) => {
		const found = await ask([deployment("Preview", said), deployment("Preview")]);

		expect(found).toEqual([{ name: "Preview", state, url: null }]);
	});

	it("says that one without any status yet is being built", async () => {
		const found = await ask([{ environment: "Preview", state: "PENDING", latestStatus: null }]);

		expect(found).toMatchObject([{ state: "building" }]);
	});

	it("names each app, by the name of its project", async () => {
		const found = await ask([
			deployment("web (Preview)", "FAILURE"),
			deployment("Preview – docs"),
			deployment("api-pr-8"),
		]);

		expect(found.map(({ name, state }) => [name, state])).toEqual([
			["api-pr-8", "ready"],
			["docs", "ready"],
			["web", "failed"],
		]);
	});

	it.each(["Production", "Production – preview", "preview-prod", "github-pages", "main", null])(
		"leaves out a deployment to %s",
		async (environment) => {
			expect(await ask([deployment(environment)])).toEqual([]);
		},
	);

	it("leaves out one that was taken down, and the older one it replaced", async () => {
		expect(await ask([deployment("Preview", "INACTIVE"), deployment("Preview")])).toEqual([]);
	});

	it.each(["http://shop.example.com", "javascript:alert(1)", "file:///etc/hosts", ""])(
		"never gives the address %s",
		async (url) => {
			expect(await ask([deployment("Preview", "ACTIVE", url)])).toEqual([]);
		},
	);

	it.each(["MERGED", "CLOSED"])(
		"offers none once the pull request is %s, as it may be gone while GitHub calls it active",
		async (state) => {
			expect(await ask([deployment("Preview")], state)).toEqual([]);
		},
	);

	it("says when GitHub gave no answer", async () => {
		const { handler } = startCore(undefined, undefined, undefined, async () => {
			throw new Error("HTTP 404");
		});

		expect((await handler(request("/previews/acme/shop/8"), PORT)).status).toBe(502);
	});
});
