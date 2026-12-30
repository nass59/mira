// @vitest-environment happy-dom
import type { Snapshot } from "@mira/contract/api";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Mira } from "./test-mira.tsx";
import { at, aTry, githubAt } from "./test-tries.ts";

let root: Root;

const NO_GH = { kind: "no_gh", text: "No gh.", command: "brew install gh" } as const;
const SIGNED_OUT = { kind: "signed_out", text: "Signed out.", command: "gh auth login" } as const;
const NO_ANSWER = { kind: "no_answer", text: "No answer.", command: "gh auth status" } as const;

const silent = (problem: Snapshot["github"]["problem"]) =>
	githubAt(30, { answeredAt: null, problem });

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

// Mira of someone new, who has neither the factory nor a project.
function show(more: Partial<Snapshot> = {}) {
	const snapshot = {
		tries: [],
		queue: [],
		outside: [],
		projects: [],
		unread: [],
		github: githubAt(30),
		factoryOn: false,
		backlogs: [],
		problems: [],
		...more,
	};

	act(() => root.render(<Mira status="connected" snapshot={snapshot} now={Date.parse(at(30))} />));
}

const dialog = () => document.querySelector('[role="dialog"][data-open], dialog[open]');
const lines = () => [...(dialog()?.querySelectorAll("li") ?? [])].map((line) => line.textContent);
const states = () =>
	lines().map((line) => /Found|Missing|Optional|Not known yet/.exec(line ?? "")?.[0]);

function press(name: string) {
	const button = [...document.querySelectorAll("button")].find((one) =>
		one.textContent?.includes(name),
	);

	act(() => button?.click());
}

describe("The setup check", () => {
	it.each([NO_GH, SIGNED_OUT, NO_ANSWER])(
		"opens by itself when nothing shows because of $kind, with the command",
		(problem) => {
			show({ github: silent(problem) });

			expect(dialog()?.textContent).toContain(problem.text);
			expect(dialog()?.textContent).toContain(problem.command);
		},
	);

	it("changes each line once its problem is fixed, and stays open", () => {
		show({ github: silent(NO_GH) });
		expect(states()).toEqual(["Missing", "Not known yet", "Optional", "Optional"]);

		show({ github: silent(SIGNED_OUT) });
		expect(states()).toEqual(["Found", "Missing", "Optional", "Optional"]);

		show();
		expect(states()).toEqual(["Found", "Found", "Optional", "Optional"]);

		show({ tries: [aTry()], projects: ["acme/shop"], factoryOn: true });
		expect(states()).toEqual(["Found", "Found", "Found", "Found"]);
	});

	it("does not open again by itself once closed", () => {
		show({ github: silent(NO_GH) });
		press("Close");
		show({ github: silent(SIGNED_OUT) });

		expect(dialog()).toBeNull();
	});

	it.each([
		{ why: "the factory is missing", more: {} },
		{ why: "GitHub was not asked yet", more: { github: silent(null) } },
		{
			why: "the logs still show tasks",
			more: { tries: [aTry()], projects: ["acme/shop"], github: silent(SIGNED_OUT) },
		},
	])("stays closed when $why", ({ more }) => {
		show(more);

		expect(dialog()).toBeNull();
	});

	it("opens from the status line, and names the labels that start a task", () => {
		show();
		press("Factory off");

		expect(lines()[3]).toContain("factory dev");
		expect(dialog()?.textContent).toContain("ready-for-agent and factory");
	});

	it("says that logs can't be read, not that there are none", () => {
		show({ problems: ["The logs can't be opened"] });
		press("Factory off");

		expect(lines()[2]).toContain("The logs can't be opened.");
	});
});
