// @vitest-environment happy-dom
import type { Snapshot, Try } from "@mira/contract/api";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Screens } from "./screens.tsx";
import { at, aTry, githubAt, outsideWork, projectsOf } from "./test-tries.ts";

let root: Root;

beforeEach(() => {
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
	vi.unstubAllGlobals();
});

function show(tries: Try[], more: Partial<Snapshot> = {}) {
	const rest = {
		queue: [],
		outside: [],
		unread: [],
		factoryOn: true,
		problems: [],
		github: githubAt(30),
	};

	act(() =>
		root.render(
			<Screens
				hidden={[]}
				onHidden={() => {}}
				status="connected"
				snapshot={{ tries, projects: projectsOf(tries), ...rest, ...more }}
				now={Date.parse(at(30))}
			/>,
		),
	);
}

function press(title: string) {
	const row = [...document.querySelectorAll("button")].find((button) =>
		button.textContent.includes(title),
	);

	expect(row, title).toBeDefined();
	act(() => row?.click());
}

const pane = () => document.querySelector('[aria-label="Opened task"]');
const opened = () => pane()?.querySelector("h1")?.textContent;
const mainLink = () => pane()?.querySelector<HTMLAnchorElement>("header a");

const review = aTry({
	title: "Sort notes",
	state: "review",
	needsYou: true,
	pullRequest: 8,
	endedAt: at(20),
});
const running = aTry({ id: "b", issue: "8", title: "Export notes" });
const older = aTry({
	id: "c",
	issue: "9",
	title: "Sync notes",
	state: "needs_info",
	needsYou: true,
	endedAt: at(5),
});

describe("the opened task", () => {
	it("is the first of the list, and stays open when another one comes before it", () => {
		show([running, review]);

		expect(opened()).toBe("Sort notes");

		show([older, running, review]);

		expect(opened()).toBe("Sort notes");
	});

	it("is the one you chose, also once it has moved to another group", () => {
		show([running, review]);
		press("Export notes");

		expect(opened()).toBe("Export notes");

		show([review, { ...running, state: "merged", endedAt: at(29) }]);

		expect(opened()).toBe("Export notes");
	});

	it("follows a queued issue once the factory starts it", () => {
		show([review], { queue: [{ project: "acme/shop", issue: "8", title: "Export notes" }] });
		press("Export notes");

		expect(mainLink()?.href).toBe("https://github.com/acme/shop/issues/8");

		show([review, running]);

		expect(opened()).toBe("Export notes");
		expect(pane()?.textContent).toContain("Starting");
	});

	it("still changes before GitHub's first answer, when the list is a guess", () => {
		show([running, review], { github: githubAt(30, { answeredAt: null }) });

		expect(opened()).toBe("Sort notes");

		show([running, { ...review, state: "merged", needsYou: false }]);

		expect(opened()).toBe("Export notes");
	});

	it.each([
		{ why: "never started", tries: [] },
		{ why: "starts again", tries: [aTry({ issue: "41", state: "stopped", endedAt: at(5) })] },
	])("links to your own pull request for an issue that $why, until it closes", ({ tries }) => {
		const queue = [{ project: "acme/shop", issue: "41", title: "Shortcuts" }];
		const more = { projects: ["acme/shop"], queue };
		const link = () => pane()?.querySelector<HTMLAnchorElement>('a[href$="/acme/shop/pull/44"]');

		show(tries, { ...more, outside: [outsideWork()] });
		press("Has PR #44");

		expect(pane()?.textContent).toContain("Already has PR #44");
		expect(link()).toBeTruthy();

		show(tries, more);

		expect(pane()?.textContent).not.toContain("Already has");
		expect(link()).toBeNull();
	});

	it("can be your own pull request, until it is merged", () => {
		const own = () => document.querySelector('[aria-label="Opened pull request"] h1')?.textContent;

		show([review], { outside: [outsideWork({ isDraft: true })] });
		press("Add shortcuts");

		expect(own()).toBe("Add shortcuts");

		show([review], { outside: [outsideWork()] });

		expect(own()).toBe("Add shortcuts");

		show([review]);

		expect(opened()).toBe("Sort notes");
	});

	it("leaves out your own pull requests of the projects you filter out", () => {
		show([review], {
			projects: ["acme/shop", "acme/notes"],
			outside: [outsideWork({ project: "acme/notes" })],
		});

		const shop = document.querySelector<HTMLElement>('[aria-label="shop, 1 waiting"]');

		act(() => shop?.click());

		expect(document.querySelector("main")?.textContent).not.toContain("Add shortcuts");
	});

	it("is of all projects again once the chosen project is gone", () => {
		show([review], { projects: ["acme/shop", "acme/notes"] });

		const notes = document.querySelector<HTMLElement>('[aria-label="notes"]');

		act(() => notes?.click());

		expect(opened()).toBeUndefined();

		show([review]);

		expect(opened()).toBe("Sort notes");
	});

	it("gives way to the first of the list when its project is filtered out", () => {
		show([review, { ...older, project: "acme/notes" }]);

		expect(opened()).toBe("Sync notes");

		const shop = document.querySelector<HTMLElement>('[aria-label="shop, 1 waiting"]');

		act(() => shop?.click());

		expect(opened()).toBe("Sort notes");
	});
});
