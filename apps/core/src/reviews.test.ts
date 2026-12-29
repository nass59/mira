import { reviewsSchema } from "@mira/contract/api";
import { describe, expect, it } from "vite-plus/test";
import { PORT, request, startCore } from "./test-core.ts";

const PAGE = "https://github.com/acme/shop/pull/8";
const person = (login: string) => ({ __typename: "User", login });
const bot = (login: string) => ({ __typename: "Bot", login });

const review = (state: string, author: object | null, hour: number, body = "Rename it") => ({
	state,
	author,
	submittedAt: `2026-12-29T${hour}:00:00Z`,
	url: `${PAGE}#pullrequestreview-${hour}`,
	body,
});

const thread = (more: object = {}, comment: object = {}, totalCount = 1) => ({
	isResolved: false,
	isOutdated: false,
	path: "src/a.ts",
	line: 12,
	originalLine: 10,
	comments: {
		totalCount,
		nodes: [
			{ state: "SUBMITTED", author: person("ada"), url: `${PAGE}#r1`, body: "Why?", ...comment },
		],
	},
	...more,
});

const get = (act: (args: string[]) => Promise<string>) =>
	startCore(undefined, undefined, undefined, undefined, act).handler(
		request("/reviews/acme/shop/8"),
		PORT,
	);

const answerWith = (pullRequest: object | null) =>
	JSON.stringify({ data: { repository: { pullRequest } } });

// The core over a GitHub that has these.
async function ask(reviews: object[], threads: object[] = [], more = 0) {
	const response = await get(async (args) => {
		expect(args).toEqual(expect.arrayContaining(["owner=acme", "name=shop"]));
		expect(args.join()).toContain("pullRequest(number: 8)");

		return answerWith({
			reviews: { totalCount: reviews.length, nodes: reviews },
			reviewThreads: { totalCount: threads.length + more, nodes: threads },
		});
	});

	return reviewsSchema.parse(await response.json());
}

describe("the reviews of a pull request", () => {
	it("hold one that asks for changes, with its author, text and place", async () => {
		expect((await ask([review("CHANGES_REQUESTED", person("ada"), 10)])).reviews).toEqual([
			{ author: "ada", isBot: false, text: "Rename it", url: `${PAGE}#pullrequestreview-10` },
		]);
	});

	it("drop it once the same person approves, not when another one does", async () => {
		const asked = review("CHANGES_REQUESTED", person("ada"), 11);

		expect((await ask([asked, review("APPROVED", person("ada"), 12)])).reviews).toEqual([]);
		expect((await ask([asked, review("APPROVED", person("bob"), 12)])).reviews).toHaveLength(1);
		expect((await ask([review("APPROVED", person("ada"), 10), asked])).reviews).toHaveLength(1);
	});

	it("never take two deleted accounts for the same person", async () => {
		const found = await ask([review("CHANGES_REQUESTED", null, 10), review("APPROVED", null, 11)]);

		expect(found.reviews).toMatchObject([{ author: "ghost", isBot: false }]);
	});

	it("hold unresolved threads, with their file and line, and no resolved one", async () => {
		const { threads } = await ask([], [thread({}, {}, 3), thread({ isResolved: true })]);

		expect(threads).toEqual([
			{
				author: "ada",
				isBot: false,
				text: "Why?",
				url: `${PAGE}#r1`,
				path: "src/a.ts",
				line: 12,
				isOutdated: false,
				replyCount: 2,
			},
		]);
	});

	it("give the first line of an outdated thread, and none for a whole file", async () => {
		const { threads } = await ask(
			[],
			[thread({ isOutdated: true, line: null }), thread({ line: null, originalLine: null })],
		);

		expect(threads).toMatchObject([
			{ line: 10, isOutdated: true },
			{ line: null, isOutdated: false },
		]);
	});

	it("leave out a comment you did not send yet", async () => {
		expect((await ask([], [thread({}, { state: "PENDING" })])).threads).toEqual([]);
	});

	it("put people before bots", async () => {
		const found = await ask(
			[
				review("CHANGES_REQUESTED", bot("rabbit"), 10),
				review("CHANGES_REQUESTED", person("ada"), 11),
			],
			[thread({}, { author: bot("rabbit") }), thread()],
		);

		expect(found.reviews.map(({ author }) => author)).toEqual(["ada", "rabbit"]);
		expect(found.threads.map(({ isBot }) => isBot)).toEqual([false, true]);
	});

	it("say when GitHub has more than Mira read", async () => {
		expect((await ask([], [thread()])).isPartial).toBe(false);
		expect((await ask([], [thread()], 30)).isPartial).toBe(true);
	});

	it("are never none when GitHub gave no answer, or does not know the pull request", async () => {
		const silent = await get(async () => {
			throw new Error("HTTP 502");
		});
		const unknown = await get(async () => answerWith(null));

		expect([silent.status, unknown.status]).toEqual([502, 502]);
	});
});
