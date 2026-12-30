import { describe, expect, it } from "vite-plus/test";
import { PORT, request, startCore } from "./test-core.ts";

const ID = "a1".repeat(20);

function coreWith(act: (args: string[]) => Promise<string>) {
	const core = startCore(undefined, undefined, undefined, undefined, act);

	return (path: string) => core.handler(request(path), PORT);
}

describe("the text of a file", () => {
	it("is what GitHub has under the id of its content", async () => {
		// GitHub breaks it into lines.
		const content = Buffer.from("const é = 1;\n")
			.toString("base64")
			.replace(/(.{8})/, "$1\n");
		const ask = coreWith(async (args) => {
			expect(args).toEqual([`repos/acme/shop/git/blobs/${ID}`]);

			return JSON.stringify({ content, encoding: "base64" });
		});

		const response = await ask(`/files/acme/shop/${ID}`);

		expect(await response.json()).toBe("const é = 1;\n");
	});

	it.each(["main", "deleted", `${ID}%2F..`])("is never asked by anything else: %s", async (id) => {
		const calls: string[][] = [];
		const ask = coreWith(async (args) => {
			calls.push(args);

			return "";
		});

		const response = await ask(`/files/acme/shop/${id}`);

		expect(response.status).toBe(400);
		expect(calls).toEqual([]);
	});

	it("is never empty when GitHub gave no answer", async () => {
		const ask = coreWith(async () => {
			throw new Error("HTTP 502");
		});

		const response = await ask(`/files/acme/shop/${ID}`);

		expect(response.status).toBe(502);
	});
});
