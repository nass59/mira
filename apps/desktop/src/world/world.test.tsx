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
const queue = [{ project: "acme/web", issue: "9", title: "Print notes" }];

const button = (name: string) =>
	[...document.querySelectorAll("button")].find(({ textContent }) =>
		textContent?.trim().startsWith(name),
	);
const click = (name: string) => act(async () => button(name)?.click());
const rows = () =>
	[...document.querySelectorAll('[aria-label="Tasks on the machines"] button')].map(
		({ textContent }) => textContent,
	);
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
	// No icon and no logs, unless a test has some.
	vi.stubGlobal(
		"fetch",
		vi.fn(async () => new Response(null, { status: 500 })),
	);
	localStorage.clear();
	root = createRoot(document.body.appendChild(document.createElement("div")));

	await act(async () =>
		root.render(
			<Mira
				core={{ port: 1, token: "a" }}
				status="connected"
				snapshot={{
					tries,
					queue,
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

it("says what is on every machine, and what each task is, in rows of buttons", async () => {
	expect(button("shop")?.textContent).toBe("shop Implement running");
	expect(button("web")?.textContent).toBe("web 1 up next, 1 waiting for you");
	expect(rows()).toEqual(["Sort notes", "Issue #8", "Print notes, on GitHub"]);
	// What hangs in the picture is not said twice.
	expect(document.querySelector('[role="img"]')?.closest("[aria-hidden]") ?? null).toBeNull();

	await click("Sort notes");

	expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Sort notes");
});

it("goes to a machine and to one of its stations, and back, without the picture", async () => {
	await click("shop");

	expect(button("shop")?.getAttribute("aria-pressed")).toBe("true");
	expect(rows()).toEqual(["Sort notes"]);

	await click("Review");

	expect(button("Review")?.getAttribute("aria-pressed")).toBe("true");
	expect(rows()).toEqual([]);

	await click("Review");

	expect(rows()).toEqual(["Sort notes"]);

	await click("shop");

	expect(rows()).toHaveLength(3);
});

it("replays the last day in the title and the rows, and goes back to now", async () => {
	const events = [
		{
			ts: at(0),
			type: "delivery.started",
			project: "acme/shop",
			ticket: "7",
			branch: "factory/7-a",
		},
		{ ts: at(1), type: "run.started", stage: "implement" },
	];

	vi.stubGlobal(
		"fetch",
		vi.fn(async () => Response.json([{ id: "try-a", events }])),
	);

	const slider = document.querySelector<HTMLInputElement>('input[type="range"]');
	const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;

	await act(async () => {
		setValue?.call(slider, String(Date.parse(at(5))));
		slider?.dispatchEvent(new Event("input", { bubbles: true }));
	});
	await vi.waitFor(() => expect(title()).toMatch(/^Back at /));

	// GitHub only says what is up next now.
	expect(rows()).not.toContain("Print notes, on GitHub");

	await click("Live");

	expect(title()).toBe("1 running, 1 waiting for you");
	expect(rows()).toContain("Print notes, on GitHub");
});

it("stays at now when the last day's logs can't be read, and says so", async () => {
	await click("Replay 24 hours");
	await vi.waitFor(() =>
		expect(document.body.textContent).toContain("Mira can't read the last day's logs"),
	);

	expect(title()).toBe("1 running, 1 waiting for you");
});
