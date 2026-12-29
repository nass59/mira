import { changesSchema } from "@mira/contract/api";
import { describe, expect, it } from "vite-plus/test";
import { PORT, request, startCore } from "./test-core.ts";

type Pull = { sha?: string; files: object[]; total?: number };

const file = (index: number, more: object = {}) => ({
	filename: `src/${index}.ts`,
	status: "modified",
	additions: 2,
	deletions: 1,
	patch: "@@ -1 +1,2 @@\n-a\n+b\n+c",
	...more,
});

// The core over a GitHub with one pull request, which `pull` describes at the time of each call.
function coreWith(pull: () => Pull) {
	const calls: string[] = [];
	const core = startCore(undefined, undefined, async (path) => {
		const { sha = "one", files, total = files.length } = pull();
		const page = /^repos\/acme\/shop\/pulls\/8\/files\?per_page=100&page=(\d+)$/.exec(path)?.[1];

		calls.push(path);

		if (page !== undefined) {
			return JSON.stringify(files.slice((Number(page) - 1) * 100, Number(page) * 100));
		}

		if (path !== "repos/acme/shop/pulls/8") {
			throw new Error("HTTP 404");
		}

		return JSON.stringify({
			head: { sha },
			commits: 2,
			changed_files: total,
			additions: total * 2,
			deletions: total,
		});
	});

	return { calls, ask: (path = "/changes/acme/shop/8") => core.handler(request(path), PORT) };
}

const read = async (response: Response) => changesSchema.parse(await response.json());

describe("the changes of a pull request", () => {
	it("gives its size, and each file with its counts and diff", async () => {
		const files = [
			file(1),
			file(2, { status: "renamed", previous_filename: "src/old.ts", patch: undefined }),
			file(3, { status: "added" }),
		];
		const { ask } = coreWith(() => ({ files }));

		const changes = await read(await ask());

		expect(changes).toMatchObject({
			head: "one",
			commitCount: 2,
			fileCount: 3,
			added: 6,
			removed: 3,
		});
		expect(changes.files).toEqual([
			{
				path: "src/1.ts",
				oldPath: null,
				change: "changed",
				added: 2,
				removed: 1,
				diff: "@@ -1 +1,2 @@\n-a\n+b\n+c",
			},
			expect.objectContaining({ path: "src/2.ts", oldPath: "src/old.ts", diff: null }),
			expect.objectContaining({ path: "src/3.ts", change: "added" }),
		]);
	});

	it("gives every file of a large one, in order", async () => {
		const files = Array.from({ length: 250 }, (_, index) => file(index));
		const { ask } = coreWith(() => ({ files }));

		const changes = await read(await ask());

		expect(changes.files.map(({ path }) => path)).toEqual(files.map(({ filename }) => filename));
	});

	it("asks for no more than the 3,000 files GitHub lists", async () => {
		const { ask, calls } = coreWith(() => ({ files: [], total: 5_000 }));

		const changes = await read(await ask());

		expect(changes.fileCount).toBe(5_000);
		expect(calls).toHaveLength(31);
	});

	it("asks for the files again only after a new commit", async () => {
		let pull: Pull = { files: [file(1)] };
		const { ask, calls } = coreWith(() => pull);

		await ask();
		await ask();

		expect(calls.filter((path) => path.includes("/files"))).toHaveLength(1);

		pull = { sha: "two", files: [file(2)] };

		expect((await read(await ask())).files[0]?.path).toBe("src/2.ts");
	});

	it("says when GitHub gave no answer", async () => {
		const { ask } = coreWith(() => ({ files: [] }));

		expect((await ask("/changes/acme/unknown/8")).status).toBe(502);
	});

	it.each([
		"/changes/acme/shop/8/files",
		"/changes/acme/shop/x",
		"/changes/acme/..%2Fshop/8",
		"/changes/../acme/shop/8",
		"/changes/acme/shop%3Fa/8",
	])("asks GitHub nothing for %s", async (path) => {
		const { ask, calls } = coreWith(() => ({ files: [] }));

		expect((await ask(path)).status).toBe(404);
		expect(calls).toEqual([]);
	});
});
