// @vitest-environment happy-dom
import type { Snapshot } from "@mira/contract/api";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Screens } from "./screens.tsx";
import { at, githubAt, passed, aTry } from "./test-tries.ts";

const snapshot = (more: Partial<Snapshot> = {}): Snapshot => ({
	tries: [aTry({ title: "Sort notes", state: "merged", endedAt: at(9) })],
	queue: [],
	outside: [],
	projects: ["acme/shop"],
	unread: [],
	github: githubAt(30),
	factoryOn: true,
	problems: [],
	...more,
});

// Safe: the point is a value the types rule out, which only its reader trips on.
const broken = null as never;

function open(first: Snapshot) {
	const root = createRoot(document.body.appendChild(document.createElement("div")));
	const show = (next: Snapshot) =>
		act(() =>
			root.render(
				<Screens
					hidden={[]}
					onHidden={() => {}}
					status="connected"
					snapshot={next}
					now={Date.parse(at(30))}
				/>,
			),
		);

	show(first);

	return { show, close: () => act(() => root.unmount()) };
}

function press(name: string) {
	const button = [...document.querySelectorAll("button")].find(({ textContent }) =>
		textContent.startsWith(name),
	);

	expect(button, name).toBeDefined();
	act(() => button?.click());
}

const text = () => document.body.textContent;

describe("a crash", () => {
	let app: ReturnType<typeof open> | undefined;
	const log = vi.spyOn(console, "error");

	beforeEach(() => {
		vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
		log.mockReset();
	});

	afterEach(() => {
		app?.close();
		document.body.replaceChildren();
		vi.unstubAllGlobals();
	});

	it("stays on its screen, is logged, and goes away with Reload", () => {
		app = open(snapshot({ queue: broken }));

		expect(text()).toContain("This screen hit a problem");
		expect(log.mock.calls.flat()).toContainEqual(expect.any(TypeError));

		press("History");

		expect(text()).not.toContain("This screen hit a problem");
		expect(text()).toContain("Sort notes");

		press("Home");
		app.show(snapshot());
		press("Reload");

		expect(text()).toContain("All clear");
	});

	it("in a task leaves the screen behind it usable", () => {
		const steps = [{ ...passed("implement", 0, 9, 1, "end"), givenSkills: broken }];

		app = open(
			snapshot({ tries: [aTry({ title: "Sort notes", state: "merged", endedAt: at(9), steps })] }),
		);

		// Home opens its first task by itself.
		expect(text()).toContain("This task hit a problem");
		expect(text()).not.toContain("This screen hit a problem");
		expect(text()).toContain("All clear");

		press("History");

		expect(text()).not.toContain("This task hit a problem");

		press("Sort notes");

		expect(text()).toContain("This task hit a problem");

		press("Costs");

		expect(text()).not.toContain("This task hit a problem");
		expect(text()).toContain("Sort notes");
	});
});
