// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { usePreferences } from "./preferences.ts";
import { Screens } from "./screens.tsx";
import { at, aTry, githubAt, projectsOf } from "./test-tries.ts";

let root: Root;

const tries = [aTry({ title: "Sort notes", state: "review", needsYou: true, pullRequest: 12 })];
const snapshot = {
	tries,
	queue: [],
	outside: [],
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

const press = (selector: string) =>
	act(() => document.querySelector<HTMLElement>(selector)?.click());
const isMenuOpen = () => document.querySelector('[role="menu"][data-open]') !== null;
const isListOpen = () => document.querySelector('[role="dialog"][data-open]') !== null;

function turnOff() {
	press('[aria-label="Shortcuts"]');
	press('[role="switch"]');
	type("Escape");
}

describe("the shortcuts of a single key", () => {
	it("act until you turn them off", () => {
		type("s");

		expect(isMenuOpen()).toBe(true);
	});

	it("do nothing once they are off, and no button names one", () => {
		turnOff();
		type("s");
		type("c");
		type("?");

		expect([isMenuOpen(), isListOpen()]).toEqual([false, false]);
		expect(document.activeElement?.tagName).not.toBe("TEXTAREA");
		expect(
			document.querySelectorAll('main [aria-keyshortcuts="S"], main [title="C"]'),
		).toHaveLength(0);
	});

	it("stay off after a restart, and their list still opens from its button", () => {
		turnOff();
		quit();
		start();
		type("?");

		expect(isListOpen()).toBe(false);

		press('[aria-label="Shortcuts"]');

		expect(isListOpen()).toBe(true);
		expect(document.querySelector('[role="switch"]')?.getAttribute("aria-checked")).toBe("false");
	});
});
