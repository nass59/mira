// @vitest-environment happy-dom
import type { Snapshot } from "@mira/contract/api";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { CoreStatus } from "./core-connection.ts";
import { useOpening } from "./opening.tsx";
import { Mira } from "./test-mira.tsx";
import { at, aTry, githubAt, projectsOf } from "./test-tries.ts";

let root: Root;

beforeEach(() => {
	vi.useFakeTimers();
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

type OpeningProps = { snapshot?: Snapshot | undefined; status: CoreStatus };

function OpeningMira({ snapshot, status }: OpeningProps) {
	const isOpening = useOpening(snapshot);

	return (
		<Mira status={status} snapshot={snapshot} isOpening={isOpening} now={Date.parse(at(30))} />
	);
}

const show = (snapshot?: Snapshot, status: CoreStatus = "connected") =>
	act(() => root.render(<OpeningMira snapshot={snapshot} status={status} />));
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const text = () => document.body.textContent;
const spoken = () => document.querySelector('[role="status"]')?.textContent;

const tries = [aTry({ state: "review", needsYou: true, pullRequest: 8, endedAt: at(20) })];
const answered: Snapshot = {
	tries,
	queue: [],
	outside: [],
	projects: projectsOf(tries),
	unread: [],
	factoryOn: true,
	backlogs: [],
	problems: [],
	github: githubAt(30),
};
const guess: Snapshot = { ...answered, github: githubAt(30, { answeredAt: null }) };

describe("opening Mira", () => {
	it("shows no number until GitHub answers, then everything at once", () => {
		show();

		expect(spoken()).toBe("Mira is loading");
		expect(text()).not.toMatch(/\d/);

		show(guess);

		expect(text()).not.toMatch(/\d|All clear/);

		show(answered);

		expect(text()).toContain("1 thing needs you");
		expect(spoken()).toBeUndefined();
	});

	it("shows what the logs say after 2 seconds without GitHub, and that it still checks", () => {
		show();
		wait(10_000);
		show(guess);
		wait(1_900);

		expect(text()).not.toContain("needs you");

		wait(100);

		expect(text()).toContain("1 thing needs you");
		expect(text()).toContain("Checking GitHub…");
	});

	it("never goes back to loading, also when a new project has no answer yet", () => {
		show(answered);
		show(guess);

		expect(text()).toContain("1 thing needs you");
		expect(spoken()).toBeUndefined();
	});

	it("shows the problems of the logs from the start, so they push nothing down later", () => {
		show({ ...guess, problems: ["The log of try a can't be opened"] });

		expect(text()).toContain("The log of try a can't be opened");
	});

	it("says so when the core doesn't start, and stops loading", () => {
		show(undefined, "stopped");

		expect(document.querySelector('[role="alert"]')?.textContent).toContain("core keeps stopping");
		expect(spoken()).toBeUndefined();
	});
});
