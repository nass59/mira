// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Mira } from "./test-mira.tsx";
import { at, aTry, githubAt, projectsOf } from "./test-tries.ts";

let root: Root;
let visited: string[];

const waiting = (issue: string, minute: number) =>
	aTry({
		id: issue,
		issue,
		title: `Task ${issue}`,
		state: "review",
		needsYou: true,
		pullRequest: Number(issue) + 100,
		endedAt: at(minute),
	});

function visit(event: MouseEvent) {
	// Safe: the test only listens for clicks on elements.
	const link = (event.target as Element).closest("a");

	if (link !== null) {
		event.preventDefault();
		visited.push(link.href);
	}
}

beforeEach(() => {
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	visited = [];
	document.addEventListener("click", visit);
	root = createRoot(document.body.appendChild(document.createElement("div")));

	const running = aTry({ id: "5", issue: "5", title: "Task 5" });
	const done = aTry({ id: "4", issue: "4", title: "Task 4", state: "merged", endedAt: at(9) });
	const tries = [waiting("1", 1), waiting("2", 2), waiting("3", 3), done, running];
	const rest = {
		queue: [],
		outside: [],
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
	document.removeEventListener("click", visit);
	vi.unstubAllGlobals();
});

function type(key: string, more: KeyboardEventInit = {}) {
	const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more });

	act(() => void (document.activeElement ?? document.body).dispatchEvent(event));
}

function pressCommand(digit: string) {
	const isApple = /mac/i.test(navigator.platform);

	type(digit, { code: `Digit${digit}`, metaKey: isApple, ctrlKey: !isApple });
}

const opened = () => document.querySelector('[aria-label="Opened task"] h1')?.textContent;
const screen = () => document.querySelector('nav [aria-current="page"]')?.textContent;

describe("the keyboard", () => {
	it("goes through three waiting tasks and opens each on GitHub, right after Mira opens", () => {
		type("Enter");
		type("ArrowDown");
		type("Enter");
		type("ArrowDown");
		type("Enter");

		expect(visited).toEqual([101, 102, 103].map((n) => `https://github.com/acme/shop/pull/${n}`));
	});

	it("moves the focus with the opened task, and stops at both ends", () => {
		type("ArrowUp");

		expect(opened()).toBe("Task 1");

		type("ArrowDown");

		expect(opened()).toBe("Task 2");
		expect(document.activeElement?.textContent).toContain("Task 2");

		type("ArrowDown");
		type("ArrowDown");
		type("ArrowDown");

		// Task 4 is in a folded group.
		expect(opened()).toBe("Task 5");
	});

	it("reaches a group once it is unfolded", () => {
		const groups = [...document.querySelectorAll('[aria-label="Tasks"] details')];

		groups.at(-1)?.setAttribute("open", "");
		type("ArrowDown");
		type("ArrowDown");
		type("ArrowDown");
		type("ArrowDown");

		expect(opened()).toBe("Task 4");
	});

	it("leaves the arrows alone when the focus is outside the list", () => {
		document.querySelector<HTMLElement>('[aria-label="Opened task"] summary, header a')?.focus();
		type("ArrowDown");

		expect(opened()).toBe("Task 1");
	});

	it.each([
		{ code: "3", name: "History" },
		{ code: "2", name: "World" },
	])("opens $name with its number", ({ code, name }) => {
		pressCommand(code);

		expect(screen()).toBe(name);
	});

	it("stays on its screen while a task covers it", () => {
		pressCommand("2");

		const task = [...document.querySelectorAll("main button")].find(
			({ textContent }) => textContent === "Task 5",
		);

		// Safe: a button is an HTMLElement.
		act(() => (task as HTMLElement).click());

		expect(document.querySelector('[role="dialog"][data-open]')).not.toBeNull();

		pressCommand("1");

		expect(screen()).toBe("World");
	});

	it("goes to the text box that asks for changes, but not to one that isn't there", () => {
		type("a");

		expect(document.activeElement).toBe(document.body);

		type("c");

		expect(document.activeElement?.closest("section")?.getAttribute("aria-label")).toBe(
			"Ask for changes",
		);
		expect(document.activeElement?.closest("details")?.open).toBe(true);
	});

	it("decides on a task that covers World too", () => {
		pressCommand("2");

		const row = [...document.querySelectorAll<HTMLElement>("main button")].find(
			({ textContent }) => textContent === "Task 1",
		);

		act(() => row?.click());

		expect(document.querySelector('[role="dialog"][data-open]')).not.toBeNull();

		type("s");

		expect(document.querySelector('[role="menu"][data-open]')).not.toBeNull();

		type("Escape");
		type("c");

		expect(document.activeElement?.tagName).toBe("TEXTAREA");
	});
});
