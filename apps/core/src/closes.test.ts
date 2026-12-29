import { closedSchema } from "@mira/contract/api";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PORT, request, startCore } from "./test-core.ts";

const CLOSED = JSON.stringify({ state: "closed", merged: false });

// The core over a GitHub that answers each call with `reply`.
function gitHub(reply: () => string = () => CLOSED) {
	const calls: string[][] = [];
	const act = async (args: string[]) => {
		calls.push(args);

		return reply();
	};

	const { handler } = startCore(undefined, undefined, undefined, undefined, act);
	const post = (headers = {}, path = "/closes/acme/shop/8") =>
		handler(request(path, headers, { method: "POST" }), PORT);

	return { calls, post, close: async () => closedSchema.parse(await (await post()).json()) };
}

const failing = (stderr: string) => () => {
	throw Object.assign(new Error(stderr), { stderr });
};

beforeEach(() => {
	vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("closing a pull request", () => {
	it("only changes its state, so its branch stays", async () => {
		const github = gitHub();

		expect(await github.close()).toEqual({ outcome: "closed" });
		expect(github.calls).toEqual([
			["repos/acme/shop/pulls/8", "--raw-field", "state=closed", "--method", "PATCH"],
		]);
	});

	it("does not say it is closed when it was merged", async () => {
		const github = gitHub(() => JSON.stringify({ state: "closed", merged: true }));

		expect(await github.close()).toEqual({
			outcome: "not_closed",
			reason: "It is already merged.",
		});
	});

	it("gives GitHub's reason when it refuses", async () => {
		const github = gitHub(failing("gh: Must have write access. (HTTP 403)\n"));

		expect(await github.close()).toEqual({
			outcome: "not_closed",
			reason: "GitHub says: Must have write access.",
		});
	});

	it.each([
		["a timeout", failing("timeout")],
		["an error of GitHub's own", failing("gh: Bad gateway (HTTP 502)")],
		["an answer that is not closed", () => JSON.stringify({ state: "open", merged: false })],
	])("does not claim to know after %s", async (_, reply) => {
		expect(await gitHub(reply).close()).toEqual({ outcome: "unconfirmed" });
	});

	it("refuses a wrong origin, a missing token and a path that is not a pull request", async () => {
		const github = gitHub();

		expect((await github.post({ origin: "https://evil.example" })).status).toBe(403);
		expect((await github.post({ authorization: "" })).status).toBe(401);
		expect((await github.post({}, "/closes/acme/shop/8/merge")).status).toBe(404);
		expect(github.calls).toEqual([]);
	});
});
