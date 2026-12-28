// @vitest-environment happy-dom
import type { Previews as AllPreviews } from "@mira/contract/api";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Previews } from "./previews.tsx";

const READY = { name: "web", state: "ready", url: "https://web.example.com" } as const;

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

async function show(previews: AllPreviews) {
	answer = () => Response.json(previews);
	act(() =>
		root.render(<Previews core={{ port: 1, token: "a" }} project="acme/shop" pullRequest={8} />),
	);
	await wait(300);
}

const text = () => document.body.textContent;
const links = () => [...document.querySelectorAll("a")].map((link) => link.getAttribute("href"));

describe("the previews of a pull request", () => {
	it("open with a button, without a name when there is one", async () => {
		await show([READY]);

		expect(text()).toBe("Open preview ↗");
		expect(links()).toEqual([READY.url]);
	});

	it("have their names when there are several, and a button only when ready", async () => {
		await show([
			{ name: "api", state: "building", url: null },
			{ name: "docs", state: "failed", url: null },
			READY,
		]);

		expect(text()).toBe("Building preview: apiPreview failed: docsOpen preview: web ↗");
		expect(links()).toEqual([READY.url]);
	});

	it("show nothing when there is none", async () => {
		await show([]);

		expect(text()).toBe("");
	});

	it("are not offered while GitHub does not answer, as a newer commit may be there", async () => {
		await show([READY]);

		answer = () => new Response("", { status: 502 });
		await wait(30_000);

		expect(text()).toBe("Can't check the preview");
		expect(links()).toEqual([]);

		answer = () => Response.json([READY]);
		await wait(30_000);

		expect(links()).toEqual([READY.url]);
	});
});
