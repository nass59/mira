// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Description } from "./description.tsx";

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

const give = (description: string) => {
	answer = () => Response.json(description);
};

const goSilent = () => {
	answer = () => new Response("", { status: 502 });
};

async function show() {
	const core = { port: 1, token: "a" };

	act(() => root.render(<Description core={core} project="acme/shop" pullRequest={8} />));
	await wait(300);
}

const text = () => document.body.textContent;
const isOpen = () => document.querySelector("details")?.open;

describe("the description of a pull request", () => {
	it("shows as formatted text", async () => {
		give("Notes were **lost**.");
		await show();

		expect(document.querySelector(".markdown")?.innerHTML).toBe(
			"<p>Notes were <strong>lost</strong>.</p>",
		);
		expect(isOpen()).toBe(true);
	});

	it.each([
		["many words", "word ".repeat(500)],
		["many lines", "- a\n".repeat(40)],
	])("is folded when it has %s, until you open it", async (_, long) => {
		give(long);
		await show();

		expect(isOpen()).toBe(false);

		act(() => document.querySelector("summary")?.click());
		await wait(30_000);

		expect(isOpen()).toBe(true);
	});

	it.each(["", " \n", "<!-- Say what\n\nand why -->\n", "<!-- a --><!-- never ends"])(
		"says when there is none: %j",
		async (description) => {
			give(description);
			await show();

			expect(text()).toBe("Descriptionnone");
		},
	);

	it("never says that there is none while GitHub does not answer", async () => {
		goSilent();
		await show();

		expect(text()).toBe("DescriptionMira can't read it from GitHub right now.");

		give("");
		await wait(30_000);
		goSilent();
		await wait(30_000);

		expect(text()).toBe("DescriptionMira can't read it from GitHub right now.");
	});

	it("stays while GitHub does not answer", async () => {
		give("Why");
		await show();
		goSilent();
		await wait(30_000);

		expect(text()).toBe("DescriptionWhy");
	});

	it("hides comments, but not those in code", async () => {
		give("<!-- a\n\nb -->\nWhy <!-- c -->not\n\n`<!-- d -->`\n\n```\n<!-- e -->\n```");
		await show();

		expect(text()).toBe("Description\nWhy not\n<!-- d -->\n<!-- e -->\n");
	});
});
