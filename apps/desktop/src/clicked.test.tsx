// @vitest-environment happy-dom
import type { Snapshot } from "@mira/contract/api";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Announced } from "./alerts.ts";
import { usePreferences } from "./preferences.ts";
import { Screens } from "./screens.tsx";
import { at, aTry, githubAt, outsideWork } from "./test-tries.ts";

let root: Root;

const first = aTry({ id: "a", title: "Sort notes", state: "review", needsYou: true });
const print = aTry({ id: "b", issue: "8", project: "acme/web", title: "Print notes" });
const waiting = { ...print, state: "review", needsYou: true, endedAt: at(5) } as const;
const merged = { ...waiting, state: "merged", needsYou: false } as const;

const task: Announced = { key: "acme/web#8", project: "acme/web", title: "Print notes" };
const work: Announced = { key: "acme/web#44", project: "acme/web", title: "Add shortcuts" };
const open = outsideWork({ project: "acme/web" });

function Mira({ clicked, more }: { clicked?: Announced; more: Partial<Snapshot> }) {
	const [preferences, remember] = usePreferences();
	const snapshot = {
		tries: [first, waiting],
		queue: [],
		outside: [open],
		projects: ["acme/shop", "acme/web"],
		unread: [],
		github: githubAt(30),
		factoryOn: true,
		backlogs: [],
		problems: [],
		...more,
	};

	return (
		<Screens
			status="connected"
			snapshot={snapshot}
			now={Date.parse(at(30))}
			clicked={clicked}
			preferences={preferences}
			onRemember={remember}
		/>
	);
}

beforeEach(() => {
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	localStorage.clear();
	root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
	vi.unstubAllGlobals();
});

function click(about: Announced, more: Partial<Snapshot> = {}) {
	act(() => root.render(<Mira more={more} />));
	act(() => root.render(<Mira more={more} clicked={{ ...about }} />));
}

const screen = () => document.querySelector('nav [aria-current="page"]')?.textContent;
const pane = () => document.querySelector('main [aria-label^="Opened"]');
const opened = () => pane()?.querySelector("h1")?.textContent;

describe("a click on a notification", () => {
	it.each([task, work])("opens $title in Home, from another screen and project", (about) => {
		localStorage.setItem("screen", "history");
		localStorage.setItem("project", "acme/shop");

		click(about);

		expect(screen()).toContain("Home");
		expect(opened()).toBe(about.title);
		expect(localStorage.getItem("project")).toBe("");
	});

	it("keeps the project you chose when it is the right one", () => {
		localStorage.setItem("project", "acme/web");

		click(task);

		expect(opened()).toBe("Print notes");
		expect(localStorage.getItem("project")).toBe("acme/web");
	});

	it("opens a task that no longer waits for you as it stands now", () => {
		click(task, { tries: [first, merged] });

		expect(opened()).toBe("Print notes");
		expect(pane()?.textContent).toContain("Merged");
	});

	it("says that outside work is no longer open, and still leads to it", () => {
		click(work, { outside: [] });

		expect(opened()).toBe("Add shortcuts");
		expect(pane()?.textContent).toContain("Merged or closed");
		expect(pane()?.querySelector("header a")?.getAttribute("href")).toBe(
			"https://github.com/acme/web/pull/44",
		);
	});

	it("does not call outside work closed before GitHub answers", () => {
		click(work, { outside: [], github: githubAt(30, { answeredAt: null }) });

		expect(opened()).toBe("Add shortcuts");
		expect(pane()?.textContent).not.toContain("Merged or closed");
	});

	it("opens what is in a project you have hidden since", () => {
		localStorage.setItem("hidden-projects", "acme/web");

		click(task);

		expect(document.querySelector('[role="dialog"][data-open] h2')?.textContent).toBe(
			"Print notes",
		);

		click(work);

		expect(document.querySelector('[role="dialog"][data-open]')).toBeNull();
		expect(opened()).toBe("Add shortcuts");
		expect(pane()?.textContent).toContain("Review PR #44");
	});

	it("opens the same one again after you went elsewhere", () => {
		click(task);

		const row = [...document.querySelectorAll<HTMLElement>("[data-row]")].find((each) =>
			each.textContent.includes("Sort notes"),
		);

		act(() => row?.click());

		expect(opened()).toBe("Sort notes");

		click(task);

		expect(opened()).toBe("Print notes");
	});
});
