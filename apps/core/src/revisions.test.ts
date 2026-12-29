import { type Sent, sentSchema } from "@mira/contract/api";
import { describe, expect, it, vi } from "vite-plus/test";
import { PORT, request, startCore } from "./test-core.ts";

const ID = "0e4b7f0c-6f0a-4a57-9d3c-0d6a3c1f8b11";

type Fails = "read" | "comment" | "comment, though it arrived";

// A pull request on GitHub. Each call in `fails` fails once.
function gitHub(headRefName = "factory/7-cart", state = "OPEN") {
	const comments: string[] = [];
	const fails = new Set<Fails>();

	const failOnce = (call: Fails) => {
		if (fails.delete(call)) {
			throw new Error("HTTP 502");
		}
	};

	async function act(args: string[]): Promise<string> {
		if (args[0] === "graphql") {
			failOnce("read");
			expect(args).toContain("owner=acme");
			expect(args.join(" ")).toContain("pullRequest(number: 12)");

			const nodes = comments.map((body) => ({ body }));

			return JSON.stringify({
				data: { repository: { pullRequest: { state, headRefName, comments: { nodes } } } },
			});
		}

		expect(args.slice(0, 2)).toEqual(["repos/acme/shop/issues/12/comments", "--raw-field"]);
		failOnce("comment");
		comments.push(args[2]?.replace(/^body=/, "") ?? "");
		failOnce("comment, though it arrived");

		return "{}";
	}

	const start = () => startCore(undefined, undefined, undefined, undefined, act).handler;
	let handler = start();

	return {
		comments,
		fails,
		restart() {
			handler = start();
		},
		post: (body: unknown, headers = {}) =>
			handler(
				request("/revisions/acme/shop/12", headers, {
					method: "POST",
					body: JSON.stringify(body),
				}),
				PORT,
			),
		async ask(): Promise<Sent["outcome"]> {
			const response = await this.post({ id: ID, text: " Add a test.\n" });

			return sentSchema.parse(await response.json()).outcome;
		},
	};
}

const COMMENT = `/factory revise Add a test.\n\n<!-- mira:revise:${ID} -->`;

describe("asking the factory for changes", () => {
	it("posts the comment that starts a change round", async () => {
		const github = gitHub();

		expect(await github.ask()).toBe("sent");
		expect(github.comments).toEqual([COMMENT]);
	});

	it.each([
		["is not the factory's", "my-branch", "OPEN"],
		["is merged", "factory/7-cart", "MERGED"],
		["is closed", "factory/7-cart", "CLOSED"],
	])("posts nothing when the pull request %s", async (_, branch, state) => {
		const github = gitHub(branch, state);

		expect(await github.ask()).toBe("not_waiting");
		expect(github.comments).toEqual([]);
	});

	it("posts once for a double click", async () => {
		const github = gitHub();

		expect(await Promise.all([github.ask(), github.ask()])).toEqual(["sent", "sent"]);
		expect(github.comments).toEqual([COMMENT]);
	});

	it.each([
		["read", "not_sent", 0],
		["comment", "unconfirmed", 0],
		["comment, though it arrived", "unconfirmed", 1],
	] as const)(
		"says what was done when GitHub fails (%s), and a retry posts it once in all",
		async (call, outcome, count) => {
			vi.spyOn(console, "error").mockImplementation(() => {});

			const github = gitHub();

			github.fails.add(call);

			expect(await github.ask()).toBe(outcome);
			expect(github.comments).toHaveLength(count);

			github.restart();

			expect(await github.ask()).toBe("sent");
			expect(github.comments).toEqual([COMMENT]);
		},
	);

	it("refuses an empty request, a wrong origin and a missing token", async () => {
		const github = gitHub();
		const good = { id: ID, text: "Add a test." };

		expect((await github.post({ ...good, text: " " })).status).toBe(400);
		expect((await github.post(good, { origin: "https://evil.example" })).status).toBe(403);
		expect((await github.post(good, { authorization: "" })).status).toBe(401);
		expect(github.comments).toEqual([]);
	});
});
