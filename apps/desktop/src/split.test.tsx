// @vitest-environment happy-dom
import type { Try } from "@mira/contract/api";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Mira } from "./test-mira.tsx";
import { at, aTry, githubAt, passed, projectsOf } from "./test-tries.ts";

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

function show(tries: Try[]) {
	const snapshot = {
		tries,
		projects: projectsOf(tries),
		queue: [],
		outside: [],
		unread: [],
		factoryOn: true,
		backlogs: [],
		problems: [],
		github: githubAt(30),
	};

	act(() => root.render(<Mira status="connected" snapshot={snapshot} now={Date.parse(at(30))} />));
}

const pane = () => document.querySelector('[aria-label="Opened task"]');
const opened = () => pane()?.querySelector("h1")?.textContent;
const split = () => pane()?.querySelector('[aria-labelledby="split"]');

function press(title: string, within: Element | null | undefined = document.body) {
	const button = [...(within?.querySelectorAll("button") ?? [])].find(({ textContent }) =>
		textContent.includes(title),
	);

	expect(button, title).toBeDefined();
	button?.focus();
	act(() => button?.click());
}

const smaller = (issue: string, more: Partial<Try["splitInto"][number]> = {}) => ({
	issue,
	title: `Part ${issue}`,
	isClosed: false,
	...more,
});
const part = (issue: string, more: Partial<Try> = {}) =>
	aTry({ id: `try-${issue}`, issue, title: `Part ${issue}`, ...more });

const whole = aTry({
	id: "whole",
	issue: "1",
	title: "Sync notes",
	state: "split",
	endedAt: at(2),
	steps: [passed("triage", 0, 2, 0.2, "end")],
	splitInto: [smaller("2"), smaller("3"), smaller("4"), smaller("5", { isClosed: true })],
});
const merged = part("2", { state: "merged", endedAt: at(9), decidedAt: at(10) });

describe("a split task", () => {
	it("lists its smaller issues with their progress, and asks nothing", () => {
		show([whole, merged, part("3")]);
		press("Sync notes");

		expect(split()?.textContent).toMatch(
			/Split into 4 issues.*1 of 4 merged.*Part 2.*Merged.*Part 3.*Working.*Part 4.*Not started.*Part 5.*Closed/,
		);
		expect(pane()?.textContent).toContain("Split into 4");
		expect(document.body.textContent).not.toMatch(/Needs an answer/i);
	});

	it("opens a started one here and the others on GitHub, and each links back", () => {
		show([whole, merged, part("3")]);
		press("Sync notes");

		const links = [...(split()?.querySelectorAll("a") ?? [])].map(({ href }) => href);

		expect(links).toEqual([
			"https://github.com/acme/shop/issues/4",
			"https://github.com/acme/shop/issues/5",
		]);

		press("Part 2", split());

		expect(opened()).toBe("Part 2");
		expect(document.activeElement?.hasAttribute("data-main-link")).toBe(true);

		press("Sync notes", pane());

		expect(opened()).toBe("Sync notes");
	});

	it("counts one split again as merged once all of its own are", () => {
		const outer = { ...whole, splitInto: [smaller("2")] };
		const inner = part("2", { state: "split", endedAt: at(3), splitInto: [smaller("6")] });

		show([outer, inner, part("6")]);
		press("Sync notes");

		expect(split()?.textContent).toMatch(/0 of 1 merged.*Split into 1/);

		show([outer, inner, part("6", { state: "merged", endedAt: at(9), decidedAt: at(9) })]);

		expect(split()?.textContent).toContain("1 of 1 merged");
	});
});
