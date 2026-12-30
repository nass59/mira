import { describe, expect, it } from "vite-plus/test";
import { PORT, request, startCore } from "./test-core.ts";

const get = (act: (args: string[]) => Promise<string>, project = "acme/shop") =>
	startCore(undefined, undefined, undefined, undefined, act).handler(
		request(`/projects/${project}`),
		PORT,
	);

const answerWith = (repository: object | null) => JSON.stringify({ data: { repository } });

const URL_OF_COMMIT = "https://github.com/acme/shop/commit/a";
const shop = answerWith({
	description: "Sells shoes",
	languages: { totalSize: 200, edges: [{ size: 150, node: { name: "TypeScript" } }] },
	defaultBranchRef: {
		target: {
			history: {
				nodes: [
					{
						messageHeadline: "Sort shoes",
						committedDate: "2026-01-15T12:00:00+02:00",
						url: URL_OF_COMMIT,
					},
				],
			},
		},
	},
});
const empty = answerWith({
	description: null,
	languages: { totalSize: 0, edges: [] },
	defaultBranchRef: null,
});
const readme = (path: string) =>
	JSON.stringify({
		path,
		// GitHub breaks it into lines.
		content: Buffer.from("# Café").toString("base64").replace(/^..../, "$&\n"),
		encoding: "base64",
	});

const refuseWith = (status: string) => {
	throw Object.assign(new Error("gh failed"), { stderr: `gh: No (HTTP ${status})` });
};

const isReadme = (args: string[]) => args[0] === "repos/acme/shop/readme";

describe("what GitHub says about a project", () => {
	it("is its description, languages, latest commits and README", async () => {
		const response = await get(async (args) => {
			if (isReadme(args)) {
				return readme("docs/README.md");
			}

			expect(args).toEqual(expect.arrayContaining(["owner=acme", "name=shop"]));

			return shop;
		});

		expect(await response.json()).toEqual({
			description: "Sells shoes",
			languages: [{ name: "TypeScript", share: 0.75 }],
			commits: [{ title: "Sort shoes", at: "2026-01-15T10:00:00.000Z", url: URL_OF_COMMIT }],
			readme: { text: "# Café", path: "docs/README.md", isMarkdown: true },
		});
	});

	it("tells a README in plain text from one in Markdown", async () => {
		const response = await get(async (args) => (isReadme(args) ? readme("README") : shop));

		expect(await response.json()).toMatchObject({ readme: { isMarkdown: false } });
	});

	it("is empty for a project without anything in it", async () => {
		const response = await get(async (args) => (isReadme(args) ? refuseWith("404") : empty));

		expect(await response.json()).toEqual({
			description: "",
			languages: [],
			commits: [],
			readme: null,
		});
	});

	it("never says that there is no README when GitHub did not answer", async () => {
		const silent = await get(async (args) => (isReadme(args) ? refuseWith("502") : shop));
		const unknown = await get(async (args) =>
			isReadme(args) ? refuseWith("404") : answerWith(null),
		);

		expect([silent.status, unknown.status]).toEqual([502, 502]);
	});

	it("asks GitHub about nothing else than a project", async () => {
		const response = await get(async () => shop, "acme/shop/issues");

		expect(response.status).toBe(404);
	});
});
