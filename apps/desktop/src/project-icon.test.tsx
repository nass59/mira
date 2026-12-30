// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { lettersOf, ProjectIcon, ProjectIconsContext, useProjectIcons } from "./project-icon.tsx";

const IMAGE = "data:image/png;base64,iVBORw0KGgo=";
const CORE = { port: 1, token: "a" };
const PROJECTS = ["acme/shop", "acme/web"];

let root: Root;
let answers: Record<string, () => Response>;

beforeEach(() => {
	vi.useFakeTimers();
	vi.spyOn(console, "error").mockImplementation(() => {});
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	vi.stubGlobal("fetch", async (url: string) => answers[new URL(url).pathname]?.());
	root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

function Icons() {
	return (
		<ProjectIconsContext value={useProjectIcons(CORE, PROJECTS)}>
			{PROJECTS.map((project) => (
				<ProjectIcon key={project} project={project} colour="project-1" />
			))}
		</ProjectIconsContext>
	);
}

const show = () => act(async () => root.render(<Icons />));
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const images = () => [...document.querySelectorAll("img")].map(({ src }) => src);
const letters = () =>
	[...document.querySelectorAll<HTMLElement>("[data-letters]")].map(
		({ dataset }) => dataset["letters"],
	);

describe("a project's icon", () => {
	it("is its letter, then its image, and always keeps its colour", async () => {
		answers = {
			"/icons/acme/shop": () => Response.json(IMAGE),
			"/icons/acme/web": () => Response.json(null),
		};
		act(() => root.render(<Icons />));

		expect(letters()).toEqual(["S", "W"]);

		await wait(0);

		expect(images()).toEqual([IMAGE]);
		expect(letters()).toEqual(["W"]);
		expect(document.querySelectorAll('i[style*="--project-1"]')).toHaveLength(2);
		expect(document.querySelectorAll('[aria-hidden="true"]')).toHaveLength(2);
	});

	it("goes back to its letter when the image can't be drawn", async () => {
		answers = {
			"/icons/acme/shop": () => Response.json(IMAGE),
			"/icons/acme/web": () => Response.json(null),
		};
		await show();
		await wait(0);
		act(() => void document.querySelector("img")?.dispatchEvent(new Event("error")));

		expect(images()).toEqual([]);
		expect(letters()).toEqual(["S", "W"]);
	});

	it("is asked for again only when GitHub did not answer", async () => {
		const shop = vi.fn(() => new Response("", { status: 502 }));
		const web = vi.fn(() => Response.json(null));

		answers = { "/icons/acme/shop": shop, "/icons/acme/web": web };
		await show();
		await wait(0);
		shop.mockImplementation(() => Response.json(IMAGE));
		await wait(120_000);

		expect(images()).toEqual([IMAGE]);
		expect(shop).toHaveBeenCalledTimes(2);
		expect(web).toHaveBeenCalledTimes(1);
	});
});

describe("the letters of projects", () => {
	const given = (...projects: string[]) => [...lettersOf(projects).values()];

	it("tell apart those that start with the same one", () => {
		expect(given("a/factory", "a/factory-scratch", "a/fan", "b/factory")).toEqual([
			"F",
			"FS",
			"FA",
			"FC",
		]);
	});

	it("stay when another project arrives", () => {
		expect(given("a/shop", "a/ship").slice(0, 1)).toEqual(given("a/shop"));
	});
});
