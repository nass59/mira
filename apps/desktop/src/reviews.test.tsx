// @vitest-environment happy-dom
import type { Reviews as AllReviews } from "@mira/contract/api";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Reviews } from "./reviews.tsx";

const PAGE = "https://github.com/acme/shop/pull/8";
const REVIEW = { author: "ada", isBot: false, text: "Rename **it**", url: `${PAGE}#review-1` };
const THREAD = {
	author: "rabbit",
	isBot: true,
	text: "Why?",
	url: `${PAGE}#r1`,
	path: "src/a.ts",
	line: 12,
	isOutdated: false,
	replyCount: 0,
};
const SILENT = "ReviewsMira can't read them from GitHub right now.";

let root: Root;
let answer: () => Response;

beforeEach(() => {
	vi.useFakeTimers();
	vi.spyOn(console, "error").mockImplementation(() => {});
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	vi.stubGlobal("fetch", async () => answer());
	root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

const give = (some: Partial<AllReviews>) => {
	answer = () => Response.json({ reviews: [], threads: [], isPartial: false, ...some });
};

const goSilent = () => {
	answer = () => new Response("", { status: 502 });
};

async function show() {
	const core = { port: 1, token: "a" };

	act(() => root.render(<Reviews core={core} project="acme/shop" pullRequest={8} />));
	await wait(300);
}

const text = () => document.body.textContent;
const links = () => [...document.querySelectorAll("a")].map((link) => link.getAttribute("href"));

describe("the reviews of a pull request", () => {
	it("show who asks for what and where, each with its link", async () => {
		give({ reviews: [REVIEW], threads: [THREAD] });
		await show();

		expect(text()).toBe(
			"Reviews1 asks for changes, 1 unresolved commentAsks for changes ↗adaRename itsrc/a.ts:12 ↗rabbit · BotWhy?",
		);
		expect(links()).toEqual([REVIEW.url, THREAD.url]);
	});

	it("say when a comment is on older code, and has replies", async () => {
		give({ threads: [{ ...THREAD, line: null, isOutdated: true, replyCount: 2 }] });
		await show();

		expect(text()).toContain("src/a.ts ↗rabbit · Bot · Outdated · 2 replies");
	});

	it("fold a long text", async () => {
		give({ reviews: [{ ...REVIEW, text: "word ".repeat(500) }] });
		await show();

		expect(document.querySelector("details")?.open).toBe(false);
	});

	it("say when a review has no text", async () => {
		give({ reviews: [{ ...REVIEW, text: "" }] });
		await show();

		expect(text()).toContain("adaNo text");
	});

	it("say when nothing is left", async () => {
		give({});
		await show();

		expect(text()).toBe("Reviewsnothing left to answer");
	});

	it("say when Mira did not read them all", async () => {
		give({ isPartial: true });
		await show();

		expect(text()).toContain("nothing left to answer in the latest ones");
		expect(links()).toEqual([PAGE]);
	});

	it("never say that there are none while GitHub does not answer", async () => {
		goSilent();
		await show();

		expect(text()).toBe(SILENT);

		give({});
		await wait(30_000);
		goSilent();
		await wait(30_000);

		expect(text()).toBe(SILENT);
	});

	it("stay while GitHub does not answer, marked as maybe out of date", async () => {
		give({ reviews: [REVIEW] });
		await show();
		goSilent();
		await wait(30_000);

		expect(text()).toBe(`${SILENT}These may be out of date.Asks for changes ↗adaRename it`);
	});
});
