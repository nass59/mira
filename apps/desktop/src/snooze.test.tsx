// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { usePreferences } from "./preferences.ts";
import { Screens } from "./screens.tsx";
import { at, aTry, githubAt, outsideWork, projectsOf } from "./test-tries.ts";

let root: Root;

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

const tries = [waiting("1", 1), waiting("2", 2)];
const snapshot = {
	tries,
	queue: [],
	outside: [outsideWork()],
	projects: projectsOf(tries),
	unread: [],
	github: githubAt(30),
	factoryOn: true,
	backlogs: [],
	problems: [],
};

function Mira() {
	const [preferences, remember] = usePreferences();

	return (
		<Screens
			status="connected"
			snapshot={snapshot}
			now={Date.parse(at(30))}
			preferences={preferences}
			onRemember={remember}
		/>
	);
}

function start() {
	root = createRoot(document.body.appendChild(document.createElement("div")));
	act(() => root.render(<Mira />));
}

function quit() {
	act(() => root.unmount());
	document.body.replaceChildren();
}

beforeEach(() => {
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	localStorage.clear();
	start();
});

afterEach(() => {
	quit();
	vi.unstubAllGlobals();
});

function type(key: string) {
	const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });

	act(() => void (document.activeElement ?? document.body).dispatchEvent(event));
}

const find = (selector: string, text: string) =>
	[...document.querySelectorAll<HTMLElement>(selector)].find(({ textContent }) =>
		textContent.includes(text),
	);
const press = (selector: string, text: string) => act(() => find(selector, text)?.click());

function snooze(choice = "Until tomorrow morning") {
	type("s");
	press('[role="menuitem"]', choice);
}

const hero = () => document.querySelector("main header")?.textContent;
const waitingList = () => document.querySelector('[aria-label="Waiting for you"]')?.textContent;
const group = () => find('[aria-label="Tasks"] details', "Snoozed");
const opened = () => document.querySelector('[aria-label^="Opened"] h1')?.textContent;
const nav = () => document.querySelector("nav")?.textContent;

describe("snoozing", () => {
	it("moves what is open to a folded group, and goes on to what waits next", () => {
		snooze();

		expect(waitingList()).not.toContain("Task 1");
		expect(group()?.textContent).toContain("Task 1");
		expect(group()?.hasAttribute("open")).toBe(false);
		expect(nav()).toContain("2 waiting");
		expect(opened()).toBe("Task 2");
		expect(document.activeElement?.textContent).toContain("Task 2");
	});

	it("never says all clear while something is snoozed", () => {
		snooze();
		snooze("Until Monday");
		snooze("Until something changes");

		expect(hero()).toBe("Nothing else needs you3 snoozed");
		expect(waitingList()).toBeUndefined();
		expect(nav()).not.toContain("waiting");
		// Nothing waits next, so it stays, and one key undoes it.
		expect(opened()).toBe("Add shortcuts");
		expect(document.activeElement?.textContent).toBe("Wake");
	});

	it("wakes by hand, with the same key", () => {
		snooze();
		press('[aria-label="Tasks"] details button', "Task 1");

		expect(find('[aria-label="Opened task"] p', "Snoozed until")).toBeDefined();

		type("s");

		expect(waitingList()).toContain("Task 1");
		expect(group()).toBeUndefined();
		expect(document.activeElement?.textContent).toBe("Snooze");
	});

	it("lasts after a restart", () => {
		snooze();
		quit();
		start();

		expect(group()?.textContent).toContain("Task 1");
	});

	it("leaves World's place for what waits, and stays in History and ⌘K", () => {
		snooze();
		press("nav button", "World");

		expect(document.querySelector("main")?.innerHTML).not.toContain("Task 1: PR to review");
		expect(document.querySelector("main")?.innerHTML).toContain("Task 2: PR to review");

		press("button", "Find");
		press('[role="dialog"] [role="option"]', "Task 1");

		expect(document.querySelector('nav [aria-current="page"]')?.textContent).toContain("History");
		expect(opened()).toBe("Task 1");
	});

	it("leaves outside work in ⌘K, which opens it in Home", () => {
		press("[data-row]", "Add shortcuts");
		snooze();
		press("nav button", "History");
		press("button", "Find");
		press('[role="dialog"] [role="option"]', "Add shortcuts");

		expect(document.querySelector('nav [aria-current="page"]')?.textContent).toContain("Home");
		expect(opened()).toBe("Add shortcuts");
		expect(group()?.textContent).toContain("Add shortcuts");
	});

	it("types an s in a text box as any other letter", () => {
		act(() => document.querySelector<HTMLElement>("main textarea")?.focus());

		expect(document.activeElement?.tagName).toBe("TEXTAREA");

		type("s");

		expect(document.querySelector('[role="menuitem"]')).toBeNull();
	});
});
