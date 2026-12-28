import { type Sent, sentSchema } from "@mira/contract/api";
import { describe, expect, it, vi } from "vite-plus/test";
import { PORT, request, startCore } from "./test-core.ts";

const ID = "0e4b7f0c-6f0a-4a57-9d3c-0d6a3c1f8b11";

type Fails = "read" | "comment" | "comment, though it arrived" | "labels";

// An issue on GitHub. Each call in `fails` fails once.
function gitHub(labels = ["bug", "needs-info"], state = "OPEN") {
	const issue = { state, labels, comments: [] as string[] };
	const fails = new Set<Fails>();
	const writes: string[] = [];

	const failOnce = (call: Fails) => {
		if (fails.delete(call)) {
			throw new Error("HTTP 502");
		}
	};

	async function act(args: string[]): Promise<string> {
		const valuesOf = (field: string) =>
			args.filter((arg) => arg.startsWith(`${field}=`)).map((arg) => arg.slice(field.length + 1));

		if (args[0] === "graphql") {
			failOnce("read");
			expect([valuesOf("owner"), valuesOf("name")]).toEqual([["acme"], ["shop"]]);

			const nodes = issue.labels.map((name) => ({ name }));
			const comments = { nodes: issue.comments.map((body) => ({ body })) };

			return JSON.stringify({
				data: { repository: { issue: { state: issue.state, labels: { nodes }, comments } } },
			});
		}

		if (args[0] === "repos/acme/shop/issues/7/comments") {
			failOnce("comment");
			writes.push("comment");
			issue.comments.push(...valuesOf("body"));
			failOnce("comment, though it arrived");

			return "{}";
		}

		expect(args.slice(0, 3)).toEqual(["repos/acme/shop/issues/7/labels", "--method", "PUT"]);
		failOnce("labels");
		writes.push("labels");
		issue.labels = valuesOf("labels[]");

		return "[]";
	}

	const start = () => startCore(undefined, undefined, undefined, undefined, act).handler;
	let handler = start();

	return {
		issue,
		fails,
		writes,
		restart() {
			handler = start();
		},
		post: (body: unknown, headers = {}, path = "/answers/acme/shop/7") =>
			handler(request(path, headers, { method: "POST", body: JSON.stringify(body) }), PORT),
		async answer(id = ID): Promise<Sent["outcome"]> {
			const response = await this.post({ id, text: "Keep both.\n" });

			return sentSchema.parse(await response.json()).outcome;
		},
	};
}

describe("an answer to the factory's question", () => {
	it("comments first, then gives the issue the labels that start the factory", async () => {
		const github = gitHub();

		expect(await github.answer()).toBe("sent");
		expect(github.writes).toEqual(["comment", "labels"]);
		expect(github.issue.comments).toEqual([`Keep both.\n\n<!-- mira:answer:${ID} -->`]);
		expect(github.issue.labels).toEqual(["bug", "ready-for-agent", "factory"]);
	});

	it.each([
		["has no question any more", ["ready-for-agent"], "OPEN"],
		["is closed", ["needs-info"], "CLOSED"],
	])("sends nothing when the issue %s", async (_, labels, state) => {
		const github = gitHub(labels, state);

		expect(await github.answer()).toBe("not_waiting");
		expect(github.writes).toEqual([]);
	});

	it("posts once for a double click", async () => {
		const github = gitHub();

		expect(await Promise.all([github.answer(), github.answer()])).toEqual(["sent", "sent"]);
		expect(github.writes).toEqual(["comment", "labels"]);
	});

	it.each([
		["read", "not_sent", []],
		["comment", "unconfirmed", []],
		["comment, though it arrived", "unconfirmed", ["comment"]],
		["labels", "only_commented", ["comment"]],
	] as const)(
		"says what was done when GitHub fails (%s), and a retry does the rest",
		async (call, outcome, done) => {
			vi.spyOn(console, "error").mockImplementation(() => {});

			const github = gitHub();

			github.fails.add(call);

			expect(await github.answer()).toBe(outcome);
			expect(github.writes).toEqual(done);

			github.restart();

			expect(await github.answer()).toBe("sent");
			expect(github.writes).toEqual(["comment", "labels"]);
		},
	);

	it("refuses what is not an answer, a wrong origin and any other action", async () => {
		const github = gitHub();
		const good = { id: ID, text: "Keep both." };

		expect((await github.post({ id: ID, text: "  " })).status).toBe(400);
		expect((await github.post({ ...good, id: "1" })).status).toBe(400);
		expect((await github.post(good, { origin: "https://evil.example" })).status).toBe(403);
		expect((await github.post(good, { authorization: "" })).status).toBe(401);
		expect((await github.post(good, {}, "/answers/acme/shop/../7")).status).toBe(404);
		expect((await github.post(good, {}, "/tries")).status).toBe(404);
		expect(github.writes).toEqual([]);
	});
});
