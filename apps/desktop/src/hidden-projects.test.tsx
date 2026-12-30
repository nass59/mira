// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { usePreferences } from "./preferences.ts";
import { Screens } from "./screens.tsx";
import { at, aTry, githubAt, outsideWork, passed, projectsOf } from "./test-tries.ts";

let root: Root;

const review = { state: "review", needsYou: true, endedAt: at(5) } as const;
const limits = { dailyLimits: { usd: 30, tries: 10 } };
const tries = [
	aTry({ id: "a", title: "Sort notes", ...limits }),
	aTry({
		id: "b",
		issue: "8",
		project: "acme/web",
		title: "Print notes",
		steps: [passed("implement", 0, 5, 4.5, "end")],
		...review,
		...limits,
	}),
];
const snapshot = {
	tries,
	queue: [{ project: "acme/web", issue: "9", title: "Share notes" }],
	outside: [outsideWork({ project: "acme/web", title: "Add shortcuts" })],
	projects: projectsOf(tries),
	unread: ["acme/web"],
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

const find = (selector: string, text: string) =>
	[...document.querySelectorAll<HTMLElement>(selector)].find((element) =>
		`${element.getAttribute("aria-label") ?? ""} ${element.textContent}`.includes(text),
	);
const press = (selector: string, text: string) => act(() => find(selector, text)?.click());
const listed = () =>
	[...document.querySelectorAll('aside [role="option"]')].map(({ textContent }) => textContent);
const main = () => document.querySelector("main")?.textContent;
const group = () => document.querySelector("aside details summary")?.textContent.trim();

function hideWeb() {
	press('aside [role="option"]', "web");
	press("button", "Hide web");
}

describe("a hidden project", () => {
	it("leaves every screen, and all projects show again", () => {
		hideWeb();

		expect(listed()).toEqual(["All projects", "shop"]);
		expect(find('[aria-selected="true"]', "All projects")).toBeDefined();
		expect(document.querySelector("nav")?.textContent).not.toContain("waiting");

		for (const screen of ["Home", "World", "History"]) {
			press("nav button", screen);

			expect(main()).toContain("Sort notes");
			expect(main()).not.toMatch(/Print notes|Share notes|Add shortcuts|web/);
		}
	});

	it("leaves the project you chose alone when you hide another", () => {
		press('aside [role="option"]', "shop");
		press("button", "Hide web");

		expect(find('[aria-selected="true"]', "shop")).toBeDefined();
	});

	it("still counts in what was spent and tried today", () => {
		hideWeb();

		const today = document.querySelector("aside")?.textContent;

		expect(today).toContain("$4.50 of $30");
		expect(today).toContain("2 of 10");
	});

	it("is in a folded group that says how many things wait there", () => {
		expect(group()).toBeUndefined();

		hideWeb();

		expect(group()).toBe("Hidden 2 waiting");
		expect(document.querySelector("aside details")?.hasAttribute("open")).toBe(false);
	});

	it("shows again from that group", () => {
		hideWeb();
		press("aside details button", "web");

		expect(listed()).toEqual(["All projects", "shop", "web2"]);
		expect(group()).toBeUndefined();
		expect(main()).toContain("Print notes");
	});

	it("keeps the focus near, so the keyboard can go on", () => {
		hideWeb();

		expect(document.activeElement?.tagName).toBe("SUMMARY");

		press("aside details button", "web");

		expect(document.activeElement?.textContent).toBe("All projects");
	});

	it("stays hidden after a restart", () => {
		hideWeb();
		quit();
		start();

		expect(listed()).toEqual(["All projects", "shop"]);
		expect(group()).toBe("Hidden 2 waiting");
	});

	it("keeps its tasks in ⌘K, which open over the screen", () => {
		hideWeb();
		press("button", "Find");

		expect(find('[role="dialog"] [role="option"]', "Sort notes")).toBeDefined();

		press('[role="dialog"] [role="option"]', "Print notes");

		expect(document.querySelector('[role="dialog"][data-open] h2')?.textContent).toBe(
			"Print notes",
		);
		expect(listed()).toEqual(["All projects", "shop"]);
	});

	it("keeps its pull requests outside the factory in ⌘K, which open in Home", () => {
		hideWeb();
		press("nav button", "History");
		press("button", "Find");
		press('[role="dialog"] [role="option"]', "Add shortcuts");

		expect(document.querySelector('[aria-label="Opened pull request"] h1')?.textContent).toBe(
			"Add shortcuts",
		);
		expect(listed()).toEqual(["All projects", "shop"]);
	});
});
