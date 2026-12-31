// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { usePreferences } from "./preferences.ts";
import { Screens } from "./screens.tsx";
import { at, aTry, githubAt } from "./test-tries.ts";

let root: Root;

const tries = [
	aTry({ id: "a", title: "Sort notes" }),
	aTry({ id: "b", issue: "8", project: "acme/web", title: "Print notes" }),
];

function Mira({ projects }: { projects: string[] }) {
	const [preferences, remember] = usePreferences();
	const snapshot = {
		tries: tries.filter(({ project }) => projects.includes(project)),
		queue: [],
		outside: [],
		projects,
		unread: [],
		github: githubAt(30),
		factoryOn: true,
		backlogs: [],
		problems: [],
	};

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

function start(projects = ["acme/shop", "acme/web"]) {
	root = createRoot(document.body.appendChild(document.createElement("div")));
	act(() => root.render(<Mira projects={projects} />));
}

function quit() {
	act(() => root.unmount());
	document.body.replaceChildren();
}

beforeEach(() => {
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	localStorage.clear();
});

afterEach(() => {
	quit();
	vi.unstubAllGlobals();
});

function press(selector: string, text: string) {
	const element = [...document.querySelectorAll<HTMLElement>(selector)].find(({ textContent }) =>
		textContent.includes(text),
	);

	act(() => element?.click());
}

const screen = () => document.querySelector('nav [aria-current="page"]')?.textContent;
const project = () =>
	document.querySelector('aside [role="option"][aria-selected="true"]')?.textContent;

describe("Mira after a restart", () => {
	it("opens on the screen and the project you left", () => {
		start();
		press("nav button", "History");
		press('aside [role="option"]', "web");
		quit();
		start();

		expect([screen(), project()]).toEqual(["History", "web"]);
		expect(document.querySelector("main")?.textContent).not.toContain("Sort notes");
	});

	it("shows all projects when the one you left is gone", () => {
		start();
		press('aside [role="option"]', "web");
		quit();
		start(["acme/shop"]);

		expect(project()).toBe("All projects");
		expect(document.querySelector("main")?.textContent).toContain("Sort notes");
	});

	it("opens on Home when it can't read the screen it left", () => {
		localStorage.setItem("screen", "costs");
		start();

		expect(screen()).toBe("Home");
	});

	it("stores where you were, and nothing of the tasks", () => {
		start();
		press('aside [role="option"]', "web");
		press("nav button", "World");

		expect({ ...localStorage }).toEqual({
			screen: "world",
			project: "acme/web",
			"hidden-projects": "",
			snoozes: "",
			"single-keys": "on",
		});
	});
});
