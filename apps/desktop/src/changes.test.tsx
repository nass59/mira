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
	localStorage.clear();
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
	contentId: "a",
	...more,
});

const changesOf = (files: ChangedFile[], more: Partial<AllChanges> = {}): AllChanges => ({
	head: "one",
	isOpen: true,
	news: null,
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
			<Changes
				core={CORE}
				project="acme/shop"
				pullRequest={pullRequest}
				isReady={false}
				wait={null}
			/>,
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

	describe("marked as reviewed", () => {
		const box = (path: string) =>
			document.querySelector<HTMLInputElement>(`input[aria-label="Reviewed ${path}"]`);
		const both = [file(), file({ path: "src/new file.ts" })];

		async function comeBack(files: ChangedFile[], more: Partial<AllChanges> = {}) {
			render(null);
			await show(files, more);
			unfold("Changes");
		}

		async function reviewCart() {
			await show(both);
			unfold("Changes");
			unfold("src/cart.ts");
			act(() => box("src/cart.ts")?.click());
		}

		it("fold, are counted, and stay marked when you come back", async () => {
			await reviewCart();

			expect(text()).toContain("1 of 2 files reviewed");
			expect(text()).not.toContain("total()");

			await comeBack(both);

			expect(box("src/cart.ts")?.checked).toBe(true);
			expect(box("src/new file.ts")?.checked).toBe(false);
		});

		it("can be opened again, and unmarked", async () => {
			await reviewCart();
			unfold("src/cart.ts");

			expect(text()).toContain("total()");

			act(() => box("src/cart.ts")?.click());

			expect(text()).toContain("2 files+12");
			expect(text()).toContain("total()");
		});

		it("lose the mark when a commit changes that file, and only then", async () => {
			await reviewCart();
			act(() => box("src/new file.ts")?.click());
			await comeBack([file(), file({ path: "src/new file.ts", contentId: "b" })], { head: "two" });

			expect(box("src/cart.ts")?.checked).toBe(true);
			expect(box("src/new file.ts")?.checked).toBe(false);
		});

		it("have no box once the pull request is closed, or without an id of its content", async () => {
			await show([file({ contentId: null })]);
			unfold("Changes");

			expect(box("src/cart.ts")).toBeNull();

			await reviewCart();
			await comeBack(both, { isOpen: false });

			expect(box("src/cart.ts")).toBeNull();
			expect(text()).toContain("2 files+12");
		});
	});

	describe("since you last looked", () => {
		const news = {
			from: "one",
			commitCount: 2,
			hasOthers: false,
			isCut: false,
			files: [file({ path: "src/fix.ts", added: 4, removed: 0 })],
		};
		const filesShown = () => [...document.querySelectorAll("li code")].map((c) => c.textContent);

		// Leaves the page, then comes back to it.
		async function comeBack(files: ChangedFile[], more: Partial<AllChanges>) {
			render(null);
			asked.mockReset();
			await show(files, more);
		}

		function press(name: string) {
			const item = [...document.querySelectorAll<HTMLElement>('[role="radio"]')].find(
				({ textContent }) => textContent === name,
			);

			expect(item, name).toBeDefined();
			act(() => item?.click());
		}

		async function readOne() {
			await show([file()]);
			unfold("Changes");
			unfold("src/cart.ts");
		}

		it("open on what is new, with all changes one click away", async () => {
			await readOne();
			await comeBack([file(), file({ path: "src/fix.ts" })], { head: "two", news });

			expect(asked).toHaveBeenLastCalledWith("http://127.0.0.1:1/changes/acme/shop/8?since=one");
			expect(text()).toContain("2 new commits, 1 file+4−0");

			unfold("Changes");

			expect(filesShown()).toEqual(["src/fix.ts"]);

			press("All changes");

			// The list stays open.
			expect(filesShown()).toEqual(["src/cart.ts", "src/fix.ts"]);
		});

		it("count from a commit only once you opened a file's diff", async () => {
			await show([file()]);
			unfold("Changes");
			await comeBack([file()], {});

			expect(asked).toHaveBeenLastCalledWith("http://127.0.0.1:1/changes/acme/shop/8");
		});

		it("stay on screen while you read them, until a newer commit comes", async () => {
			await readOne();
			await comeBack([file()], { head: "two", news });
			unfold("Changes");
			unfold("src/fix.ts");
			await wait(30_000);

			expect(filesShown()).toEqual(["src/fix.ts"]);
			expect(asked).toHaveBeenLastCalledWith(expect.stringContaining("?since=one"));

			answer = () => Response.json(changesOf([file()], { head: "three", news }));
			await wait(30_000);
			await wait(300);

			expect(asked).toHaveBeenLastCalledWith(expect.stringContaining("?since=two"));
		});

		it("don't take away what you read when a commit comes", async () => {
			await readOne();
			answer = () => Response.json(changesOf([file()], { head: "two", news }));
			await wait(30_000);

			expect(filesShown()).toEqual(["src/cart.ts"]);
			expect(text()).toContain("total()");

			press("Since you last looked");

			expect(filesShown()).toEqual(["src/fix.ts"]);
		});

		it("offer the choice before GitHub answers, and keep it when nothing is new", async () => {
			await readOne();
			render(null);
			render(8);

			const isOff = () =>
				[...document.querySelectorAll('[role="radio"]')].map(
					(item) => item.getAttribute("aria-disabled") === "true" || item.hasAttribute("disabled"),
				);

			expect(text()).toContain("asking GitHub…");
			expect(isOff()).toEqual([true, false]);

			await wait(300);

			expect(text()).toContain("1 file+12−3");
			expect(isOff()).toEqual([true, false]);
		});

		it("are all changes when the commit you read is gone, and say why", async () => {
			await show([file()], { news: "gone" });
			unfold("Changes");

			expect(text()).toContain("as after a rebase");
			expect(filesShown()).toEqual(["src/cart.ts"]);
		});

		it("say when files may be missing", async () => {
			await show([file()], { head: "two", news: { ...news, hasOthers: true, isCut: true } });
			unfold("Changes");

			expect(text()).toContain("took in commits from another branch");
			expect(text()).toContain("compares only 300 files");
			expect(link()).toBe("https://github.com/acme/shop/pull/8/files/one..two");
		});

		it("remember nothing of a pull request that is no longer open", async () => {
			await show([file()], { isOpen: false });
			unfold("Changes");
			unfold("src/cart.ts");

			expect(localStorage).toHaveLength(0);
		});
	});
});
