import { changesSchema } from "@mira/contract/api";
import { describe, expect, it } from "vite-plus/test";
import { PORT, request, startCore } from "./test-core.ts";

type Pull = { sha?: string; files: object[]; total?: number; compared?: object };

const [BASE, ONE, TWO] = ["0", "1", "2"].map((digit) => digit.repeat(40));

const file = (index: number, more: object = {}) => ({
	filename: `src/${index}.ts`,
	sha: `content-${index}`,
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
		const { sha = "one", files, total = files.length, compared } = pull();
		const page = /^repos\/acme\/shop\/pulls\/8\/files\?per_page=100&page=(\d+)$/.exec(path)?.[1];

		calls.push(path);

		if (page !== undefined) {
			return JSON.stringify(files.slice((Number(page) - 1) * 100, Number(page) * 100));
		}

		// Of its 2 commits, you read 1.
		if (path === `repos/acme/shop/compare/${BASE}...${ONE}?per_page=1&page=2`) {
			return JSON.stringify({ status: "ahead", ahead_by: 1 });
		}

		if (path === `repos/acme/shop/compare/${ONE}...${TWO}` && compared !== undefined) {
			return JSON.stringify(compared);
		}

		if (path.includes("/compare/")) {
			throw Object.assign(new Error("gh failed"), { stderr: "gh: Not Found (HTTP 404)" });
		}

		if (path !== "repos/acme/shop/pulls/8") {
			throw new Error("HTTP 404");
		}

		return JSON.stringify({
			state: "open",
			head: { sha },
			base: { sha: BASE },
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
				contentId: "content-1",
			},
			expect.objectContaining({ path: "src/2.ts", oldPath: "src/old.ts", diff: null }),
			expect.objectContaining({ path: "src/3.ts", change: "added" }),
		]);
	});

	it("gives a deleted file one content, whatever it held before", async () => {
		const files = [file(1, { status: "removed" }), file(2, { status: "removed" })];
		const { ask } = coreWith(() => ({ files }));

		const changes = await read(await ask());

		expect(changes.files.map(({ contentId }) => contentId)).toEqual(["deleted", "deleted"]);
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

	describe("since the commit you last read", () => {
		const since = `/changes/acme/shop/8?since=${ONE}`;
		const ahead = { status: "ahead", ahead_by: 1, files: [file(1), file(9)] };

		it("gives the new commits and their files, one put back as it was included", async () => {
			const { ask, calls } = coreWith(() => ({ sha: TWO, files: [file(1)], compared: ahead }));

			await ask(since);

			const { news, files } = await read(await ask(since));

			expect(news).toMatchObject({ from: ONE, commitCount: 1, hasOthers: false, isCut: false });
			expect(news).toHaveProperty("files.1.path", "src/9.ts");
			expect(files).toHaveLength(1);
			expect(calls.filter((path) => path.includes("/compare/"))).toHaveLength(2);
		});

		it("leaves out what only came from the branch it goes into", async () => {
			const compared = { ...ahead, ahead_by: 30 };
			const { ask } = coreWith(() => ({ sha: TWO, files: [file(1)], compared }));

			const { news } = await read(await ask(since));

			expect(news).toMatchObject({ commitCount: 1, hasOthers: true });
			expect(news).toHaveProperty("files.length", 1);
		});

		it("says when GitHub may have left out files", async () => {
			const files = Array.from({ length: 300 }, (_, index) => file(index));
			const { ask } = coreWith(() => ({ sha: TWO, files, compared: { ...ahead, files } }));

			expect((await read(await ask(since))).news).toMatchObject({ isCut: true });
		});

		it.each([
			{ why: "was replaced", compared: { ...ahead, status: "diverged" } },
			{ why: "was deleted", compared: undefined },
		])("says when that commit $why, and still gives all changes", async ({ compared }) => {
			const { ask } = coreWith(() => ({ sha: TWO, files: [file(1)], compared }));

			const changes = await read(await ask(since));

			expect(changes.news).toBe("gone");
			expect(changes.files).toHaveLength(1);
		});

		it("compares nothing when you read the last one", async () => {
			const { ask, calls } = coreWith(() => ({ sha: ONE, files: [file(1)] }));

			expect((await read(await ask(since))).news).toBeNull();
			expect(calls).toHaveLength(2);
		});

		it("refuses anything but a commit's id", async () => {
			const { ask, calls } = coreWith(() => ({ files: [] }));

			expect((await ask("/changes/acme/shop/8?since=../../main")).status).toBe(400);
			expect(calls).toEqual([]);
		});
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
