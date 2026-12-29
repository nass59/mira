import { describe, expect, it } from "vite-plus/test";
import { PORT, request, startCore } from "./test-core.ts";

const get = (act: (args: string[]) => Promise<string>) =>
	startCore(undefined, undefined, undefined, undefined, act).handler(
		request("/descriptions/acme/shop/8"),
		PORT,
	);

const answerWith = (pullRequest: object | null) =>
	JSON.stringify({ data: { repository: { pullRequest } } });

describe("the description of a pull request", () => {
	it.each(["## Why\n\nNotes were **lost**.", ""])("is the text GitHub has: %j", async (body) => {
		const response = await get(async (args) => {
			expect(args).toEqual(expect.arrayContaining(["owner=acme", "name=shop"]));
			expect(args.join()).toContain("pullRequest(number: 8)");

			return answerWith({ body });
		});

		expect(await response.json()).toBe(body);
	});

	it("is never empty when GitHub gave no answer, or does not know the pull request", async () => {
		const silent = await get(async () => {
			throw new Error("HTTP 502");
		});
		const unknown = await get(async () => answerWith(null));

		expect([silent.status, unknown.status]).toEqual([502, 502]);
	});
});
