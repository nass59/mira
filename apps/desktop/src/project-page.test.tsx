// @vitest-environment happy-dom
import type { About } from "@mira/contract/api";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Mira } from "./test-mira.tsx";
import { at, aTry, githubAt, outsideWork, passed } from "./test-tries.ts";

const NOW = Date.parse(at(30));
const done = { endedAt: at(5), pullRequest: 11 };
const tries = [
	aTry({
		id: "a",
		title: "Sort notes",
		steps: [passed("implement", 0, 5, 4.5, "end")],
		state: "merged",
		decidedAt: at(6),
		...done,
	}),
	aTry({
		id: "b",
		issue: "8",
		title: "Print notes",
		steps: [passed("implement", 0, 5, 2, "end")],
		state: "review",
		needsYou: true,
		...done,
	}),
	aTry({ id: "c", project: "acme/web", title: "Share notes", state: "review", needsYou: true }),
];
const snapshot = {
	tries,
	queue: [],
	outside: [outsideWork({ project: "acme/tools", title: "Add shortcuts" })],
	projects: ["acme/shop", "acme/web", "acme/tools", "acme/quiet"],
	unread: [] as string[],
	github: githubAt(30),
	factoryOn: true,
	backlogs: [],
	problems: [],
};
const nothing: About = { description: "", languages: [], commits: [], readme: null };

let root: Root;
let asked: string[];
let answer: () => Response;

beforeEach(() => {
	asked = [];
	answer = () => Response.json(nothing);
	vi.useFakeTimers({ now: NOW });
	vi.spyOn(console, "error").mockImplementation(() => {});
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	vi.stubGlobal("fetch", async (url: string) => {
		const { pathname } = new URL(url);

		if (!pathname.startsWith("/projects/")) {
			return new Response("", { status: 502 });
		}

		asked.push(pathname);

		return answer();
	});
	root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

const show = (more: Partial<typeof snapshot> = {}) =>
	act(() =>
		root.render(
			<Mira
				core={{ port: 1, token: "a" }}
				status="connected"
				snapshot={{ ...snapshot, ...more }}
				now={NOW}
			/>,
		),
	);
const press = (selector: string, text: string) =>
	act(() =>
		[...document.querySelectorAll<HTMLElement>(selector)]
			.find((element) =>
				`${element.getAttribute("aria-label") ?? ""} ${element.textContent}`.includes(text),
			)
			?.click(),
	);
const wait = (ms = 300) => act(() => vi.advanceTimersByTimeAsync(ms));
const main = () => document.querySelector("main")?.textContent;
const section = (name: string) =>
	document.querySelector(`main section[aria-label="${name}"]`)?.textContent;
const heading = () => document.querySelector("main h1")?.textContent;

async function open(name: string) {
	press("aside button", `About ${name}`);
	await wait();
}

describe("a project's page", () => {
	it("asks GitHub only once it is open", async () => {
		show();
		press('aside [role="option"]', "shop");
		await wait(60_000);

		expect(asked).toEqual([]);

		await open("shop");

		expect(asked).toEqual(["/projects/acme/shop"]);

		press("nav button", "Home");
		await wait(60_000);

		expect(asked).toHaveLength(1);
	});

	it("shows what the project is", async () => {
		answer = () =>
			Response.json({
				description: "Sells shoes",
				languages: [
					{ name: "TypeScript", share: 0.98 },
					{ name: "Shell", share: 0.001 },
				],
				commits: [
					{ title: "Sort shoes", at: at(10), url: "https://github.com/acme/shop/commit/a" },
				],
				readme: { text: "Buy **shoes**", path: "README.md", isMarkdown: true },
			});
		show();
		await open("shop");

		expect(main()).toContain("Sells shoes");
		expect(section("Languages")).toBe("LanguagesTypeScript 98%");
		expect(section("Latest commits")).toBe("Latest commitsSort shoes 20m ago");
		expect(document.querySelector(".markdown strong")?.textContent).toBe("shoes");
	});

	it("has the same numbers as History", async () => {
		show();
		await open("shop");

		expect(section("Spent in the last 14 days")).toContain("$6.50");
		expect(section("Merged in the last 14 days")).toContain("1 task");

		press('aside [role="option"]', "shop");
		press("nav button", "History");

		expect(main()).toContain("$6.50");

		press("main button", "Results");

		expect(main()).toContain("1 task merged");
	});

	it("shows what waits there, and opens it in Home", async () => {
		show();
		await open("shop");

		expect(section("Waiting for you")).toContain("Print notes");
		expect(section("Waiting for you")).not.toContain("Share notes");

		press("main button", "Print notes");

		expect(document.querySelector('[aria-label="Opened task"] h1')?.textContent).toBe(
			"Print notes",
		);
	});

	it("is useful without the factory, a description or a README", async () => {
		show();
		await open("tools");

		expect(main()).toContain("The factory has not worked on this project.");
		expect(main()).toContain("No description on GitHub");
		expect(main()).toContain("This project has no README.");

		press("main button", "Add shortcuts");

		expect(document.querySelector('[aria-label="Opened pull request"] h1')?.textContent).toBe(
			"Add shortcuts",
		);
	});

	it("keeps Mira's own numbers when GitHub does not answer", async () => {
		answer = () => new Response("", { status: 502 });
		show();
		await open("shop");

		expect(main()).toContain("Mira can't read this project from GitHub right now.");
		expect(main()).toContain("$6.50");
		expect(main()).not.toContain("no README");
	});

	it("says that nothing waits only when GitHub said so", async () => {
		show();
		await open("quiet");

		expect(section("Waiting for you")).toContain("Nothing waits for you here.");

		show({ unread: ["acme/quiet"] });

		expect(section("Waiting for you")).toContain("Mira can't tell without GitHub.");
	});

	it("gives way to a screen, a filter or hiding the project", async () => {
		show();
		await open("shop");

		expect(heading()).toBe("shop");
		expect(document.querySelector('nav [aria-current="page"]')).toBeNull();

		// The screen it covers.
		press("nav button", "Home");

		expect(heading()).not.toBe("shop");

		await open("shop");
		press('aside [role="option"]', "web");

		expect(heading()).not.toBe("shop");

		await open("shop");
		press("aside button", "Hide shop");

		expect(heading()).not.toBe("shop");
	});
});

describe("a README", () => {
	const read = async (text: string, more = {}) => {
		answer = () =>
			Response.json({
				...nothing,
				readme: { text, path: "docs/README.md", isMarkdown: true, ...more },
			});
		show();
		await open("shop");

		return document.querySelector('main section[aria-label="README"]')!;
	};

	it("keeps the words of its HTML, and loads and runs nothing", async () => {
		const shown = await read(
			'<p align="center">\n<img src="https://x.dev/a.png" alt="Build">\n<b>Fast</b>\n</p>\n\n<script>alert(1)</script>\n\n![Logo](https://x.dev/b.png)',
		);

		expect(shown.querySelector("img, script, b, iframe")).toBeNull();
		expect(shown.textContent).toContain("Image: Build");
		expect(shown.textContent).toContain("Fast");
		expect(shown.textContent).toContain("Image: Logo");
		expect(shown.textContent).not.toContain("<p");
	});

	it("links to its neighbours on GitHub, and nowhere else", async () => {
		const shown = await read(
			"[a](guide.md) [b](#install) [c](https://x.dev) [d](//x.dev) [e](javascript:alert(1))",
		);

		expect([...shown.querySelectorAll("a")].map((link) => link.href)).toEqual([
			"https://github.com/acme/shop/blob/HEAD/docs/guide.md",
			"https://github.com/acme/shop/blob/HEAD/docs/README.md#install",
		]);
	});

	it("in plain text shows as it is", async () => {
		const shown = await read("SHOP\n====\n* not a list", { isMarkdown: false });

		expect(shown.querySelector("pre")?.textContent).toBe("SHOP\n====\n* not a list");
	});
});
