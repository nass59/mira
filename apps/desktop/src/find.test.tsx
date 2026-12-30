// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Find } from "./find.tsx";
import { Mira } from "./test-mira.tsx";
import { at, aTry, githubAt, outsideWork, projectsOf } from "./test-tries.ts";

let root: Root;

beforeEach(() => {
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	root = createRoot(document.body.appendChild(document.createElement("div")));

	const merged = { state: "merged", endedAt: at(2) } as const;
	const tries = [
		aTry({ id: "a", issue: "7", title: "Export notes", ...merged, pullRequest: 11 }),
		aTry({ id: "b", issue: "7", title: "Export notes", ...merged, pullRequest: 12 }),
		aTry({ id: "c", issue: "71", title: "Sort notes", project: "acme/web", ...merged }),
		aTry({ id: "d", issue: "8", title: "Print notes", state: "review", needsYou: true }),
		aTry({ id: "e", issue: "9", title: "Share notes", project: "acme/web" }),
	];
	const rest = {
		queue: [],
		outside: [
			outsideWork(),
			outsideWork({ pullRequest: 45, title: "Try themes", issues: [], state: "draft" }),
		],
		unread: [],
		factoryOn: true,
		backlogs: [],
		problems: [],
		github: githubAt(30),
	};

	act(() =>
		root.render(
			<Mira
				status="connected"
				snapshot={{ tries, projects: projectsOf(tries), ...rest }}
				now={Date.parse(at(30))}
			/>,
		),
	);
});

afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
	vi.unstubAllGlobals();
});

function type(key: string, more: KeyboardEventInit = {}) {
	const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more });

	act(() => void (document.activeElement ?? document.body).dispatchEvent(event));
}

// The dialog takes the focus after a frame, and gives it back after another.
const settled = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));

async function open() {
	const isApple = /mac/i.test(navigator.platform);

	type("k", { code: "KeyK", metaKey: isApple, ctrlKey: !isApple });
	await settled();
}

async function press(key: string) {
	type(key);
	await settled();
}

async function find(query: string) {
	await open();

	const input = document.querySelector('[role="combobox"]');
	// React ignores a value set on the element itself.
	const { set } = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value") ?? {};

	act(() => {
		set?.call(input, query);
		input?.dispatchEvent(new InputEvent("input", { bubbles: true }));
	});
}

const button = (name: string) =>
	[...document.querySelectorAll<HTMLElement>("button")].find(({ textContent }) =>
		textContent.includes(name),
	);
const isOpen = () => document.querySelector('[role="dialog"][data-open]') !== null;
const found = () =>
	[...document.querySelectorAll<HTMLElement>('[role="option"]')]
		.filter(
			(option) => option.closest('[role="dialog"]') !== null && option.closest("[hidden]") === null,
		)
		.map(({ textContent }) => textContent.trim());
const groups = () =>
	[...document.querySelectorAll('[role="dialog"] [role="group"]')]
		.filter((group) => group.closest("[hidden]") === null)
		.map(
			(group) => document.getElementById(group.getAttribute("aria-labelledby") ?? "")?.textContent,
		);
const highlighted = () =>
	document.querySelector('[data-slot="command-item"][data-highlighted]')?.textContent;
const opened = () => document.querySelector('[aria-label="Opened task"] h1')?.textContent;
const openedPullRequest = () =>
	document.querySelector('[aria-label="Opened pull request"] h1')?.textContent;
const screen = () => document.querySelector('nav [aria-current="page"]')?.textContent;
const project = () =>
	document.querySelector('aside [role="option"][aria-selected="true"]')?.textContent;

describe("the menu that finds anything", () => {
	it.each([
		{ query: "export", by: "its title" },
		{ query: "#12", by: "its pull request" },
		{ query: "11", by: "the pull request of an earlier try" },
		{ query: "notes shop export", by: "words in any order, its project too" },
	])("finds a task by $by", async ({ query }) => {
		await find(query);

		expect(found()).toHaveLength(1);
		expect(found()[0]).toContain("Export notes");
	});

	it.each([
		{ query: "shortcuts", by: "its title" },
		{ query: "44", by: "its number" },
		{ query: "#41", by: "the issue it closes" },
	])("finds a pull request outside the factory by $by, and opens it", async ({ query }) => {
		await find(query);

		expect(found()).toHaveLength(1);
		expect(groups()).toEqual(["Outside the factory"]);

		await press("Enter");

		expect([isOpen(), screen()]).toEqual([false, "Home2 waiting"]);
		expect(openedPullRequest()).toBe("Add shortcuts");
	});

	it("opens a draft, past the project you chose", async () => {
		await find("web");
		await press("Enter");
		await find("themes");
		await press("Enter");

		expect(project()).toBe("All projects");
		expect(openedPullRequest()).toBe("Try themes");
	});

	it("prefers the whole issue number to a part of one", async () => {
		await find("7");

		expect(found()).toHaveLength(2);
		expect(highlighted()).toContain("Export notes");
	});

	it("says so when nothing matches", async () => {
		await find("zebra");

		expect(found()).toEqual([]);
		expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Nothing found");
	});

	it("opens a waiting or running task in Home, and a finished one in History", async () => {
		await find("share");
		await press("Enter");

		expect([isOpen(), screen(), opened()]).toEqual([false, "Home2 waiting", "Share notes"]);

		await find("export");
		await press("Enter");

		expect([isOpen(), screen(), opened()]).toEqual([false, "History", "Export notes"]);
	});

	it("goes to the task again after you moved on, also past a filter of History", async () => {
		await find("export");
		await press("Enter");
		act(() => button("Failed")?.click());

		expect(opened()).toBeUndefined();

		await find("export");
		await press("Enter");

		expect(opened()).toBe("Export notes");
		expect(document.activeElement?.textContent).toContain("Export notes");
	});

	it("filters by a project, and still finds the tasks of the others", async () => {
		await find("web");
		await press("Enter");

		expect(project()).toBe("web");

		await find("export");
		await press("Enter");

		expect(project()).toBe("All projects");
		expect(opened()).toBe("Export notes");
	});

	it("keeps the project filter when the task is in it", async () => {
		await find("web");
		await press("Enter");
		await find("sort");
		await press("Enter");

		expect(project()).toBe("web");
		expect(opened()).toBe("Sort notes");
	});

	it("goes to a screen with the arrows", async () => {
		await open();
		await press("ArrowDown");
		await press("Enter");

		expect(screen()).toBe("World");
	});

	it("gives the focus back on Esc", async () => {
		button("History")?.focus();
		await open();

		expect(document.activeElement?.getAttribute("role")).toBe("combobox");

		await press("Escape");

		expect(isOpen()).toBe(false);
		expect(document.activeElement).toBe(button("History"));
	});

	it("closes on the first Esc, also with a text to clear", async () => {
		await find("export");
		await press("Escape");

		expect(isOpen()).toBe(false);
	});

	it("leaves the arrows to the list after Esc, when nothing had the focus", async () => {
		await open();
		await press("Escape");
		await press("ArrowDown");

		expect(openedPullRequest()).toBe("Add shortcuts");
	});

	it("opens from the sidebar", async () => {
		act(() => button("Find")?.click());

		expect(isOpen()).toBe(true);
	});

	it("has no heading for pull requests outside the factory when there are none", () => {
		const none = () => {};

		act(() =>
			root.render(
				<Find
					tasks={[]}
					outside={[]}
					projects={[]}
					colours={new Map()}
					onScreen={none}
					onProject={none}
					onTask={none}
					onOutside={none}
				/>,
			),
		);
		act(() => button("Find")?.click());

		expect(isOpen()).toBe(true);
		expect(document.body.textContent).not.toContain("Outside the factory");
	});
});
