// @vitest-environment happy-dom
import type { Merged, MergeOffer } from "@mira/contract/api";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Merge, waitOf } from "./merge.tsx";

const SEEN = "a".repeat(40);
const NEWER = "b".repeat(40);

let root: Root;
let offer: MergeOffer;
// What the core received, and what it says to the next one.
let received: unknown[];
let reply: () => Promise<Response>;

const says = (merged: Merged) => {
	reply = async () => Response.json(merged);
};

beforeEach(() => {
	offer = { base: "main", method: "squash", blocker: null };
	received = [];
	says({ outcome: "merged" });
	vi.useFakeTimers();
	vi.spyOn(console, "error").mockImplementation(() => {});
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	vi.stubGlobal("fetch", async (_: string, init: { method?: string; body: string }) => {
		if (init.method !== "POST") {
			return Response.json(offer);
		}

		received.push(JSON.parse(init.body));

		return reply();
	});
	root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

async function show(head = SEEN, isReady = true, commitCount = 2, wait: string | null = null) {
	act(() =>
		root.render(
			<Merge
				core={{ port: 1, token: "a" }}
				project="acme/shop"
				pullRequest={8}
				head={head}
				commitCount={commitCount}
				isReady={isReady}
				wait={wait}
			/>,
		),
	);
	await act(() => vi.advanceTimersByTimeAsync(300));
}

const text = () => document.body.textContent;
const button = (label: string) =>
	[...document.querySelectorAll("button")].find((one) => one.textContent === label);
const isAsking = () => document.querySelector('[role="alertdialog"][data-open]') !== null;

async function press(label: string) {
	expect(button(label), label).toBeDefined();
	await act(async () => button(label)?.click());
}

describe("merging from Mira", () => {
	it("asks you to confirm, then merges the commit you saw", async () => {
		await show();
		await press("Merge");

		expect(isAsking()).toBe(true);
		expect(text()).toContain("Merge PR #8?");
		expect(received).toEqual([]);

		await press("Squash and merge");

		expect(received).toEqual([{ head: SEEN, method: "squash" }]);
		expect(text()).toBe("PR #8 is merged.");
		// On the body, Enter would open the main link.
		expect(document.activeElement?.getAttribute("aria-label")).toBe("Merge");
	});

	it.each([
		[1, "It has 1 commit, aaaaaaa"],
		[3, "It has 3 commits, up to aaaaaaa"],
	])("says how many commits it has (%i)", async (commitCount, message) => {
		await show(SEEN, true, commitCount);
		await press("Merge");

		expect(text()).toContain(message);
	});

	it("merges nothing when you cancel", async () => {
		await show();
		await press("Merge");
		await press("Cancel");

		expect(isAsking()).toBe(false);
		expect(received).toEqual([]);
	});

	it("ignores a second click, and stays open, while the first one is on its way", async () => {
		reply = () => new Promise(() => {});
		await show();
		await press("Merge");
		await press("Squash and merge");
		await press("Merging…");
		await press("Cancel");

		expect(received).toHaveLength(1);
		expect(isAsking()).toBe(true);
	});

	it("says why it failed, and lets you try again", async () => {
		says({ outcome: "not_merged", reason: "It is still a draft." });
		await show();
		await press("Merge");
		await press("Squash and merge");

		expect(text()).toContain("Nothing was merged. It is still a draft.");
		expect(isAsking()).toBe(false);

		says({ outcome: "merged" });
		await press("Merge");
		await press("Squash and merge");

		expect(text()).toBe("PR #8 is merged.");
	});

	it("does not know what happened when the core does not answer", async () => {
		reply = () => Promise.reject(new Error("The core stopped"));
		await show();
		await press("Merge");
		await press("Squash and merge");

		expect(text()).toContain("GitHub did not confirm the merge");
	});

	it("wants you to look again after a new commit", async () => {
		await show();
		await show(NEWER);

		expect(text()).toContain("got a new commit since you opened it");
		expect(button("Merge")).toBeUndefined();

		await press("I looked at the new commit");
		await act(() => vi.advanceTimersByTimeAsync(300));
		await press("Merge");
		await press("Squash and merge");

		expect(received).toEqual([{ head: NEWER, method: "squash" }]);
	});

	it("notices a commit that arrived before it was ready", async () => {
		await show(SEEN, false);

		expect(text()).toBe("");

		await show(NEWER);

		expect(text()).toContain("got a new commit");
	});

	it("shows a button that is off, and why, while its checks run", async () => {
		await show(SEEN, false, 2, waitOf("ci"));

		expect(text()).toBe("MergeIt waits for its checks.");
		expect(button("Merge")?.disabled).toBe(true);

		await show();

		expect(button("Merge")?.disabled).toBe(false);
	});

	it("shows a button that is off until GitHub says it can be merged", async () => {
		const shown = show();

		expect(button("Merge")?.disabled).toBe(true);

		await shown;

		expect(button("Merge")?.disabled).toBe(false);
	});

	it("says what keeps it from being merged", async () => {
		offer = { ...offer, blocker: "Not all its checks passed." };
		await show();

		expect(text()).toBe("MergeNot all its checks passed.");
		expect(button("Merge")?.disabled).toBe(true);
	});
});
