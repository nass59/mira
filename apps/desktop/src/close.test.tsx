// @vitest-environment happy-dom
import type { Closed } from "@mira/contract/api";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Close } from "./close.tsx";
import { OutsidePage } from "./outside-page.tsx";
import { TaskPage } from "./task-story.tsx";
import { at, aTry, outsideWork } from "./test-tries.ts";

const CORE = { port: 1, token: "a" };
const TRIGGER = "Close without merging…";

let root: Root;
// The paths the core was told to act on, and what it says to the next one.
let received: string[];
let reply: () => Promise<Response>;

const says = (closed: Closed) => {
	reply = async () => Response.json(closed);
};

beforeEach(() => {
	received = [];
	says({ outcome: "closed" });
	vi.spyOn(console, "error").mockImplementation(() => {});
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	vi.stubGlobal("fetch", async (url: string, init: { method?: string }) => {
		if (init.method !== "POST") {
			throw new Error("GitHub does not answer");
		}

		received.push(new URL(url).pathname);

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

const show = (page: ReactNode) => act(async () => root.render(page));

const showClose = (isOpen = true) =>
	show(
		<Close core={CORE} project="acme/shop" pullRequest={8} isOpen={isOpen} effect="Then this." />,
	);

const showTask = (more: Parameters<typeof aTry>[0]) => {
	const latest = aTry({ pullRequest: 8, endedAt: at(9), ...more });
	const task = { key: "acme/shop#7", project: "acme/shop", issue: "7", tries: [latest], latest };

	return show(
		<TaskPage
			core={CORE}
			task={{ title: null, ...task }}
			tasks={[]}
			onOpen={() => {}}
			colour={undefined}
			now={Date.parse(at(30))}
			heading={null}
		/>,
	);
};

const text = () => document.body.textContent;
const button = (label: string) =>
	[...document.querySelectorAll("button")].find((one) => one.textContent === label);
const isAsking = () => document.querySelector('[role="alertdialog"][data-open]') !== null;

async function press(label: string) {
	expect(button(label), label).toBeDefined();
	await act(async () => button(label)?.click());
}

describe("closing from Mira", () => {
	it("asks you to confirm and says what happens, then closes", async () => {
		await showClose();
		await press(TRIGGER);

		expect(isAsking()).toBe(true);
		expect(text()).toContain("Close PR #8?Nothing is merged. Then this.");
		expect(received).toEqual([]);

		await press("Close pull request");

		expect(received).toEqual(["/closes/acme/shop/8"]);
		expect(text()).toBe("PR #8 is closed. Nothing was merged.");
		// On the body, Enter would open the main link.
		expect(document.activeElement?.getAttribute("aria-label")).toBe("Close");
	});

	it("closes nothing when you cancel", async () => {
		await showClose();
		await press(TRIGGER);
		await press("Cancel");

		expect(isAsking()).toBe(false);
		expect(received).toEqual([]);
	});

	it("ignores a second click, and stays open, while the first one is on its way", async () => {
		reply = () => new Promise(() => {});
		await showClose();
		await press(TRIGGER);
		await press("Close pull request");
		await press("Closing…");
		await press("Cancel");

		expect(received).toHaveLength(1);
		expect(isAsking()).toBe(true);
	});

	it("says why it failed", async () => {
		says({ outcome: "not_closed", reason: "It is already merged." });
		await showClose();
		await press(TRIGGER);
		await press("Close pull request");

		expect(text()).toContain("Mira did not close it. It is already merged.");
		expect(isAsking()).toBe(false);
	});

	it("does not know what happened when the core does not answer, and lets you try again", async () => {
		reply = () => Promise.reject(new Error("The core stopped"));
		await showClose();
		await press(TRIGGER);
		await press("Close pull request");

		expect(text()).toContain("GitHub did not confirm, so it may be closed.");

		says({ outcome: "closed" });
		await press(TRIGGER);
		await press("Close pull request");

		expect(text()).toContain("PR #8 is closed.");
	});

	it("keeps saying it is closed once GitHub does too", async () => {
		await showClose();
		await press(TRIGGER);
		await press("Close pull request");
		await showClose(false);

		expect(text()).toContain("PR #8 is closed.");
	});
});

describe("the page of a pull request", () => {
	const lines = { added: 1, removed: 0 };

	it("says that the branch of your own stays", async () => {
		await show(<OutsidePage core={CORE} work={outsideWork()} colour={undefined} now={0} />);
		await press(TRIGGER);

		expect(text()).toContain("Its branch stays, so you can open it again on GitHub.");
	});

	it("has it above the changes, where you see it without scrolling", async () => {
		await show(<OutsidePage core={CORE} work={outsideWork()} colour={undefined} now={0} />);

		const changes = document.querySelector('[aria-label="Changes"]');
		const order = changes === null ? 0 : button(TRIGGER)?.compareDocumentPosition(changes);

		expect(order).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
	});

	it("says what the factory does with the task and its branch", async () => {
		await showTask({ state: "review", needsYou: true, lines });
		await press(TRIGGER);

		expect(text()).toContain("counts the task as abandoned: it deletes the branch");
		expect(text()).toContain("does not start issue #7 again");
	});

	it("has it for one the factory handed back, which is still open", async () => {
		await showTask({ state: "handed_back", needsYou: true, lines });

		expect(button(TRIGGER)).toBeDefined();
	});

	it.each([
		["is closed", { state: "closed" as const }],
		["gets a change round right now", { state: "working" as const, lines }],
	])("does not have it for one that %s", async (_, more) => {
		await showTask(more);

		expect(button(TRIGGER)).toBeUndefined();
	});
});
