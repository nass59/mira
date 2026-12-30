// @vitest-environment happy-dom
import type { Backlog, Queued } from "@mira/contract/api";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { OpenIssues } from "./open-issues.tsx";

const CORE = { port: 1, token: "a" };
const TRIGGER = "Send to the factory";

let root: Root;
// The paths the core was told to act on, and what it says to the next one.
let received: string[];
let reply: () => Promise<Response>;

const says = (queued: Queued) => {
	reply = async () => Response.json(queued);
};

beforeEach(() => {
	received = [];
	says({ outcome: "queued" });
	vi.spyOn(console, "error").mockImplementation(() => {});
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	vi.stubGlobal("fetch", async (url: string, init: { method?: string }) => {
		received.push(`${init.method} ${new URL(url).pathname}`);

		return reply();
	});
	root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

type Issue = Backlog["issues"][number];

const issue = (number: number, more: Partial<Issue> = {}): Issue => ({
	issue: String(number),
	title: `Title ${number}`,
	author: null,
	pullRequest: null,
	...more,
});

const show = (issues: Issue[], { isCut = false, queue = [] as string[], factoryOn = true } = {}) =>
	act(async () =>
		root.render(
			<OpenIssues
				core={CORE}
				project="acme/shop"
				snapshot={{
					backlogs: [
						{ project: "acme/web", isCut: false, issues: [issue(1)] },
						{ project: "acme/shop", isCut, issues },
					],
					queue: queue.map((number) => ({ project: "acme/shop", issue: number, title: "" })),
					factoryOn,
				}}
			/>,
		),
	);

const text = () => document.body.textContent;
const button = (label: string) =>
	[...document.querySelectorAll("button")].find((one) => one.textContent === label);

async function press(label: string) {
	expect(button(label), label).toBeDefined();
	await act(async () => button(label)?.click());
}

describe("sending an issue to the factory", () => {
	it("names the issue and asks you to confirm, then sends it", async () => {
		await show([issue(7)]);
		await press(TRIGGER);

		expect(text()).toContain("Send issue #7 to the factory?Title 7");
		expect(text()).not.toContain("not you");
		expect(text()).not.toContain("already has");
		expect(received).toEqual([]);

		await press("Send issue #7");

		expect(received).toEqual(["POST /queue/acme/shop/7"]);
		expect(button(TRIGGER)).toBeUndefined();
		expect(document.activeElement?.textContent).toBe("In Up next");
	});

	it("sends nothing when you cancel", async () => {
		await show([issue(7)]);
		await press(TRIGGER);
		await press("Cancel");

		expect(document.querySelector('[role="alertdialog"][data-open]')).toBeNull();
		expect(received).toEqual([]);
	});

	it("ignores a second click while the first one is on its way", async () => {
		reply = () => new Promise(() => {});
		await show([issue(7)]);
		await press(TRIGGER);
		await press("Send issue #7");
		await press("Sending…");

		expect(received).toHaveLength(1);
	});

	it("warns about someone else's text, a pull request that closes it and a factory that is off", async () => {
		await show([issue(7, { author: "someone", pullRequest: 44 })], { factoryOn: false });
		await press(TRIGGER);

		expect(text()).toContain("someone wrote it, not you");
		expect(text()).toContain("It already has PR #44.");
		expect(text()).toContain("The factory is off");
	});

	it("says why it failed, and lets you try again", async () => {
		says({ outcome: "not_queued", reason: "GitHub says: No." });
		await show([issue(7)]);
		await press(TRIGGER);
		await press("Send issue #7");

		expect(text()).toContain("Mira did not send it. GitHub says: No.");

		reply = () => Promise.reject(new Error("The core stopped"));
		await press(TRIGGER);
		await press("Send issue #7");

		expect(text()).toContain("GitHub did not confirm, so it may be sent.");
		expect(button(TRIGGER)).toBeDefined();
	});
});

describe("the open issues of a project", () => {
	it("does not offer one that is already in Up next", async () => {
		await show([issue(7)], { queue: ["7"] });

		expect(text()).toContain("In Up next");
		expect(button(TRIGGER)).toBeUndefined();
	});

	it("folds all but the newest", async () => {
		await show([1, 2, 3, 4, 5, 6, 7].map((number) => issue(number)));

		expect(document.querySelector("summary")?.textContent).toBe("2 more");
		expect(document.querySelectorAll("details li")).toHaveLength(2);
		expect(document.querySelectorAll("li")).toHaveLength(7);
	});

	it("says when older ones are missing", async () => {
		await show([issue(7)]);

		expect(text()).not.toContain("newest");

		await show([issue(7)], { isCut: true });

		expect(text()).toContain("Mira reads only the newest open issues.");
	});

	it("says when none is left", async () => {
		await show([]);

		expect(text()).toContain("None that the factory never started.");
	});
});
