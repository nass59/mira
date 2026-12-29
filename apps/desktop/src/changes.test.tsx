// @vitest-environment happy-dom
import type { ChangedFile, Changes as AllChanges } from "@mira/contract/api";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Changes } from "./changes.tsx";

const CORE = { port: 1, token: "a" };

let root: Root;
let answer: () => Response;
const asked = vi.fn();

beforeEach(() => {
	vi.useFakeTimers();
	vi.spyOn(console, "error").mockImplementation(() => {});
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	vi.stubGlobal("fetch", async (url: string) => {
		asked(url);

		return answer();
	});
	root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
	asked.mockReset();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

const file = (more: Partial<ChangedFile> = {}): ChangedFile => ({
	path: "src/cart.ts",
	oldPath: null,
	change: "changed",
	added: 1,
	removed: 1,
	diff: "@@ -4,2 +4,2 @@ total()\n same\n-old\n+<b>new</b>\n\\ No newline at end of file",
	...more,
});

const changesOf = (files: ChangedFile[], more: Partial<AllChanges> = {}): AllChanges => ({
	head: "one",
	commitCount: 2,
	fileCount: files.length,
	added: 12,
	removed: 3,
	files,
	...more,
});

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

const render = (pullRequest: number | null) =>
	act(() =>
		root.render(
			<Changes core={CORE} project="acme/shop" pullRequest={pullRequest} isReady={false} />,
		),
	);

async function show(files: ChangedFile[], more: Partial<AllChanges> = {}) {
	answer = () => Response.json(changesOf(files, more));
	render(8);
	await wait(300);
}

const text = () => document.body.textContent;
const link = () => document.querySelector("a")?.getAttribute("href");

function unfold(name: string) {
	const summary = [...document.querySelectorAll("summary")].find((one) =>
		one.textContent.includes(name),
	);

	expect(summary, name).toBeDefined();
	act(() => {
		const details = summary?.parentElement;

		details?.setAttribute("open", "");
		details?.dispatchEvent(new Event("toggle"));
	});
}

describe("the changes of a pull request", () => {
	it("show their size, then the files, then the diff of the one you open", async () => {
		await show([file(), file({ path: "src/new.ts", change: "added", added: 9, removed: 0 })]);

		expect(text()).toBe("Changes2 files+12−3");

		unfold("Changes");

		expect(text()).toContain("src/cart.ts+1−1");
		expect(text()).toContain("src/new.tsNew+9−0");
		expect(text()).not.toContain("total()");

		unfold("src/cart.ts");

		expect(text()).toContain("4same5−Removed: old5+Added: <b>new</b>No newline at end of file");
		expect(document.querySelector("b")).toBeNull();
	});

	it.each([
		{ why: "is too large", more: { added: 9_000 }, says: "too large for GitHub" },
		{ why: "is binary", more: { added: 0, removed: 0 }, says: "this file is binary or empty" },
		{
			why: "only moved",
			more: { added: 0, removed: 0, oldPath: "src/basket.ts" },
			says: "Was src/basket.tsNo changed lines",
		},
	])("say when a file $why, and link to GitHub", async ({ more, says }) => {
		await show([file({ diff: null, ...more })]);

		unfold("Changes");
		unfold("src/cart.ts");

		expect(text()).toContain(says);
		expect(link()).toBe("https://github.com/acme/shop/pull/8/files");
	});

	it("say when GitHub lists only some of the files", async () => {
		await show([file()], { fileCount: 5_000 });

		unfold("Changes");

		expect(text()).toContain("GitHub lists only 1 of the 5000 files");
	});

	it("say when GitHub does not answer, and come once it does", async () => {
		answer = () => new Response("", { status: 502 });
		render(8);
		await wait(300);

		expect(text()).toContain("Mira can't get these changes");
		expect(link()).toBe("https://github.com/acme/shop/pull/8/files");

		answer = () => Response.json(changesOf([file()]));
		await wait(30_000);

		expect(text()).toBe("Changes1 file+12−3");
	});

	it("stay when GitHub stops answering, and say they may be old", async () => {
		await show([file()]);

		answer = () => new Response("", { status: 502 });
		await wait(30_000);

		expect(text()).toContain("may be out of date");
		expect(text()).toContain("1 file+12−3");
	});

	it("are asked only for the pull request you stay on", async () => {
		answer = () => Response.json(changesOf([file()]));
		render(null);
		render(7);
		await wait(100);
		render(8);
		await wait(300);

		expect(asked.mock.calls).toEqual([["http://127.0.0.1:1/changes/acme/shop/8"]]);
	});
});
