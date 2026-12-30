import { describe, expect, it } from "vite-plus/test";
import { PORT, request, startCore } from "./test-core.ts";

const PNG = Buffer.from("89504e470d0a1a0a00", "hex");
const SVG = Buffer.from('<?xml version="1.0"?>\n<!-- Drawn by hand -->\n<svg viewBox="0 0 1 1"/>');

type File = { name: string; oid: string; size: number };

const file = (name: string, oid = "a1", size = 100): File => ({ name, oid, size });

// GitHub, for a project with these files in the root and in `public`. `asked` lists the ids it gave.
function startWith(root: File[] | null, inPublic: File[] | null = null, content: Buffer = PNG) {
	const calls: string[] = [];
	const { handler } = startCore(undefined, undefined, undefined, undefined, async (args) => {
		calls.push(args[0] ?? "");

		if (args[0] !== "graphql") {
			// GitHub breaks it into lines.
			const lines = content.toString("base64").replace(/^..../, "$&\n");

			return JSON.stringify({ content: lines, encoding: "base64" });
		}

		return JSON.stringify({
			data: {
				repository: {
					folder0: root && { entries: root },
					folder1: inPublic && { entries: inPublic },
				},
			},
		});
	});
	const get = () => handler(request("/icons/acme/shop"), PORT);

	return { calls, get, icon: async (): Promise<unknown> => (await get()).json() };
}

describe("the icon of a project", () => {
	it.each([
		["png", PNG],
		["svg+xml", SVG],
		["x-icon", Buffer.from("0000010001", "hex")],
	])("is an image from its repository: %s", async (type, content) => {
		const { icon } = startWith([file("README.md", "b2"), file("icon.png")], null, content);

		expect(await icon()).toBe(`data:image/${type};base64,${content.toString("base64")}`);
	});

	it("comes from the best place, past what is too large", async () => {
		const { calls, icon } = startWith(
			[file("favicon.ico", "b2"), file("icon.svg", "c3", 10_000_000)],
			[file("icon.svg", "d4")],
		);

		await icon();

		expect(calls).toEqual(["graphql", "repos/acme/shop/git/blobs/b2"]);
	});

	it("is asked for once, also when there is none", async () => {
		const some = startWith([file("icon.png")]);
		const none = startWith(null);

		await some.icon();
		await some.icon();
		await none.icon();

		expect(await none.icon()).toBeNull();
		expect(some.calls).toHaveLength(2);
		expect(none.calls).toHaveLength(1);
	});

	it.each([
		["a page", Buffer.from("<!doctype html><svg></svg>")],
		["a pointer to a large file", Buffer.from("version https://git-lfs.github.com/spec/v1")],
		["larger than GitHub said", Buffer.concat([PNG, Buffer.alloc(300_000)])],
	])("is never %s", async (_, content) => {
		expect(await startWith([file("icon.png")], null, content).icon()).toBeNull();
	});

	it("is asked for again after GitHub did not answer", async () => {
		let isSilent = true;
		const { handler } = startCore(undefined, undefined, undefined, undefined, async () => {
			if (isSilent) {
				throw new Error("gh failed");
			}

			return JSON.stringify({ data: { repository: { folder0: null } } });
		});
		const get = () => handler(request("/icons/acme/shop"), PORT);

		expect((await get()).status).toBe(502);

		isSilent = false;

		expect((await get()).status).toBe(200);
	});
});
