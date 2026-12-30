// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { Mira } from "../test-mira.tsx";
import { at, aTry, githubAt, projectsOf, step } from "../test-tries.ts";

let root: Root;

const tries = [
	aTry({ title: "Sort notes", steps: [step("implement", 1)] }),
	aTry({ id: "b", issue: "8", project: "acme/web", state: "review", needsYou: true }),
];

const button = (name: string) =>
	[...document.querySelectorAll("button")].find(({ textContent }) => textContent?.trim() === name);
const click = (name: string) => act(async () => button(name)?.click());
const title = () => document.querySelector("h1")?.textContent;

async function choose(project: string) {
	const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
		({ textContent }) => textContent?.includes(project),
	);

	await act(async () => option?.click());
}

// This window has no graphics, as on a Mac where 3D can't start.
beforeEach(async () => {
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	vi.spyOn(console, "error").mockImplementation(() => {});
	localStorage.clear();
	root = createRoot(document.body.appendChild(document.createElement("div")));

	await act(async () =>
		root.render(
			<Mira
				status="connected"
				snapshot={{
					tries,
					queue: [],
					backlogs: [],
					outside: [],
					projects: [...projectsOf(tries), "acme/mine"],
					unread: [],
					github: githubAt(30),
					factoryOn: true,
					problems: [],
				}}
				now={Date.parse(at(30))}
			/>,
		),
	);
	await click("World");
	await click("Try it in 3D");
});

afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

it("says that 3D can't start, and keeps the title and the rows", async () => {
	await vi.waitFor(() =>
		expect(document.body.textContent).toContain("World can't be drawn in 3D on this Mac."),
	);

	expect(title()).toBe("1 running, 1 waiting for you");
	expect(button("Sort notes")).toBeDefined();
});

it("follows the project you choose, and Esc goes back to all of them", async () => {
	await choose("web");

	expect(title()).toBe("1 waiting for you");

	await act(async () => {
		document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
	});

	expect(title()).toBe("1 running, 1 waiting for you");
});

it("says why a project the factory never worked on has no machine", async () => {
	await choose("mine");

	expect(document.body.textContent).toContain("The factory has not worked on mine yet");
});

it("remembers which World you chose", async () => {
	expect(localStorage.getItem("world")).toBe("3d");

	await click("Back to the island");

	expect(button("Try it in 3D")).toBeDefined();
	expect(localStorage.getItem("world")).toBe("island");
});
