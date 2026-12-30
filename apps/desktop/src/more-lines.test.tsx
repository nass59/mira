// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Diff } from "./diff.tsx";

const textOf = (length: number) =>
	Array.from({ length }, (_, index) => `text ${index + 1}\n`).join("");

// Lines 50 and 80 changed.
const partAt = (line: number) =>
	`@@ -${line},4 +${line},4 @@ part ${line}\n-old\n+text ${line}\n text ${line + 1}\n text ${line + 2}\n text ${line + 3}`;
const DIFF = `${partAt(50)}\n${partAt(80)}`;

let root: Root;
const readFile = vi.fn<() => Promise<string>>();

beforeEach(() => {
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	vi.spyOn(console, "error").mockImplementation(() => {});
	readFile.mockResolvedValue(textOf(90));
	root = createRoot(document.body.appendChild(document.createElement("div")));
	show();
});

afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
	readFile.mockReset();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

function show(diff = DIFF, read: (() => Promise<string>) | null = readFile) {
	act(() => root.render(<Diff diff={diff} path="notes.txt" readFile={read} />));
}

const buttons = () => [...document.querySelectorAll("button")].map((one) => one.textContent);
const press = (name: string) =>
	act(async () => {
		const button = [...document.querySelectorAll("button")].find((one) => one.textContent === name);

		expect(button, name).toBeDefined();
		button?.focus();
		button?.click();
	});
const text = () => document.body.textContent;

// Each line has its number, a mark and its text.
const numbers = () =>
	[...document.querySelectorAll(".group\\/line")]
		.filter((line) => !line.textContent.includes("Removed"))
		.map((line) => {
			const number = Number(line.children[0]?.textContent);

			expect(line.textContent).toMatch(new RegExp(`text ${number}$`));

			return number;
		});
const range = (from: number, to: number) =>
	Array.from({ length: to - from + 1 }, (_, index) => from + index);

describe("more of the file around a change", () => {
	it("is fetched only when you ask, and once", async () => {
		expect(readFile).not.toHaveBeenCalled();
		expect(buttons()).toEqual([
			"Show more before line 50",
			"Show more after line 53",
			"Show more before line 80",
			"Show more after line 83",
		]);

		await press("Show more before line 50");
		await press("Show more after line 53");

		expect(readFile).toHaveBeenCalledTimes(1);
		expect(numbers()).toEqual([...range(30, 73), ...range(80, 83)]);
	});

	it("stops where the next part and the file start and end", async () => {
		await press("Show more before line 50");
		await press("Show more before line 30");
		await press("Show lines 1–9");
		await press("Show more before line 80");
		await press("Show lines 54–59");
		await press("Show lines 84–90");

		expect(numbers()).toEqual(range(1, 90));
		expect(buttons()).toEqual([]);
		expect(text()).toContain("End of the file");
		// They are one part now.
		expect(text()).not.toContain("@@");
	});

	it("keeps the focus in the diff when its button goes away", async () => {
		await press("Show more before line 80");
		await press("Show lines 54–59");

		expect(document.activeElement).toBe(document.querySelector("[tabindex='-1']"));
	});

	it("says when GitHub does not answer, and keeps the diff", async () => {
		readFile.mockRejectedValueOnce(new Error("502"));
		await press("Show more before line 50");

		expect(text()).toContain("GitHub does not answer");
		expect(numbers()).toEqual([...range(50, 53), ...range(80, 83)]);

		await press("Show more before line 50");

		expect(text()).not.toContain("GitHub does not answer");
		expect(numbers()).toContain(30);
	});

	it("starts afresh with another diff, even if the answer comes after it", async () => {
		let answer: (text: string) => void = () => {};

		readFile.mockReturnValueOnce(
			new Promise((resolve) => {
				answer = resolve;
			}),
		);
		await press("Show more before line 50");

		expect(buttons()).toContain("Asking GitHub…");

		show(partAt(60));
		await act(async () => answer(textOf(90)));

		expect(numbers()).toEqual(range(60, 63));
		expect(buttons()).toEqual(["Show more before line 60", "Show more after line 63"]);
	});

	it("is not offered for a file that can't be read", () => {
		show(DIFF, null);

		expect(buttons()).toEqual([]);
		expect(text()).toContain("part 50");
	});
});
