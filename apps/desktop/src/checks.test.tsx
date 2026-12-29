// @vitest-environment happy-dom
import type { Checks as AllChecks, PullRequestState, TryState } from "@mira/contract/api";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Checks } from "./checks.tsx";

const FAILED = { name: "CI / test", state: "failed", url: "https://ci.example.com/1" } as const;
const PASSED = { name: "CI / lint", state: "passed", url: "https://ci.example.com/2" } as const;
const SKIPPED = { name: "CI / deploy", state: "skipped", url: null } as const;
const RUNNING = { name: "CodeRabbit", state: "running", url: null } as const;

let root: Root;
let answer: () => Response;

beforeEach(() => {
	vi.useFakeTimers();
	vi.spyOn(console, "error").mockImplementation(() => {});
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	vi.stubGlobal("fetch", async () => answer());
	root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

const give = (checks: AllChecks["checks"], total = checks.length) => {
	answer = () => Response.json({ total, checks });
};

async function show(state: TryState | PullRequestState = "ci_failed") {
	const core = { port: 1, token: "a" };

	act(() => root.render(<Checks core={core} project="acme/shop" pullRequest={8} state={state} />));
	await wait(300);
}

const text = () => document.body.textContent;
const colour = () =>
	document.querySelector("svg")?.parentElement?.className ??
	document.querySelector("summary span span")?.className;
const folded = () => document.querySelector("details")?.textContent;
const links = () => [...document.querySelectorAll("a")].map((link) => link.getAttribute("href"));

describe("the checks of a pull request", () => {
	it("show what failed or runs, and fold what passed", async () => {
		give([FAILED, RUNNING, PASSED]);
		await show();

		expect(folded()).toBe("1 passedPassedCI / lint ↗");
		expect(text()).toBe(
			`Checks1/3 passed, 1 failed, 1 runningFailedCI / test ↗RunningCodeRabbit${folded()}`,
		);
		expect(links()).toEqual([FAILED.url, PASSED.url]);
	});

	it.each([
		["red once one failed", [FAILED, RUNNING, PASSED], "1/3 passed", "text-bad"],
		["blue while one runs", [RUNNING, PASSED], "1/2 passed", "text-work"],
		["green once all passed", [PASSED, SKIPPED], "1/1 passed", "text-ok"],
	])("are %s", async (_, checks, count, look) => {
		give(checks);
		await show();

		expect(text()).toContain(`Checks${count}`);
		expect(colour()).toContain(look);
	});

	it("follow one that runs", async () => {
		give([RUNNING]);
		await show("ci");

		expect(text()).toBe("Checks0/1 passed, 1 runningRunningCodeRabbit");

		give([{ ...RUNNING, state: "passed" }]);
		await wait(30_000);

		expect(text()).toBe("Checks1/1 passedPassedCodeRabbit");
	});

	it("never say that they passed while GitHub does not answer", async () => {
		give([PASSED]);
		await show("review");

		answer = () => new Response("", { status: 502 });
		await wait(30_000);

		expect(text()).toBe("ChecksMira can't read them from GitHub right now.");
	});

	it("say when there is none, or more than Mira lists", async () => {
		give([]);
		await show("review");

		expect(text()).toBe("Checksnone on its last commit");

		give([PASSED], 130);
		await wait(30_000);

		expect(text()).toContain("Checks1/130 passed");
		expect(colour()).toContain("text-soft");
		expect(text()).toContain("Mira lists only 1 of the 130 checks.");
		expect(links()).toContain("https://github.com/acme/shop/pull/8/checks");
	});

	it.each(["merged", "closed", "working"] as const)("do not show on one %s", async (state) => {
		give([PASSED]);
		await show(state);

		expect(text()).toBe("");
	});
});
