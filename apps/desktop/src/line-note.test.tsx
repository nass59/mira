// @vitest-environment happy-dom
import { ANSWER_LIMIT } from "@mira/contract/api";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { KeepDrafts } from "./answers.tsx";
import { AskForChanges, requestKeyOf } from "./ask-for-changes.tsx";
import { Diff } from "./diff.tsx";
import { NotesContext, noteOn } from "./line-note.tsx";
import { aTry } from "./test-tries.ts";

const DIFF = "@@ -4,2 +4,2 @@ total()\n same\n-old()\n+fresh()";
const ready = aTry({ state: "review", needsYou: true, pullRequest: 12 });

let root: Root;

beforeEach(() => {
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	vi.stubGlobal("fetch", async () => Response.json({ outcome: "sent" }));
	root = createRoot(document.body.appendChild(document.createElement("div")));
	show();
});

afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
	vi.unstubAllGlobals();
});

function show({ isUnfolded = true, latest = ready } = {}) {
	act(() =>
		root.render(
			<KeepDrafts>
				<NotesContext value={requestKeyOf(latest)}>
					{isUnfolded ? <Diff diff={DIFF} path="src/cart.ts" readFile={null} /> : null}
					<AskForChanges core={{ port: 1, token: "a" }} aTry={latest} />
				</NotesContext>
			</KeepDrafts>,
		),
	);
}

const lines = () => [...document.querySelectorAll<HTMLElement>("[data-line]")];
const lineOf = (name: string) => lines().find((line) => line.dataset["line"] === name);
const button = (name: string) =>
	[...document.querySelectorAll("button")].find((one) => one.textContent === name);
const press = (name: string) => act(async () => button(name)?.click());
const noteBox = () => document.querySelector<HTMLTextAreaElement>("form textarea");
const request = () => [...document.querySelectorAll("textarea")].at(-1);
const choose = (name: string) => act(() => lineOf(name)?.click());

function write(box: HTMLTextAreaElement | null | undefined, value: string) {
	act(() => {
		// React listens to the value the browser sets, not to the property it replaced.
		Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(box, value);
		box?.dispatchEvent(new Event("input", { bubbles: true }));
	});
}

describe("a note on a line", () => {
	it("goes after what you wrote, with its place and its code", async () => {
		write(request(), "Two things.");
		choose("line 5");
		write(noteBox(), "Rename it.");
		await press("Add note");
		choose("removed line 5");
		write(noteBox(), "Keep this.");
		await press("Add note");

		expect(request()?.value).toBe(
			"Two things.\n\n`src/cart.ts`, line 5, `fresh()`:\nRename it.\n\n`src/cart.ts`, removed line 5, `old()`:\nKeep this.",
		);
		expect(document.body.textContent).toContain("Note added");
		expect(document.activeElement).toBe(lineOf("removed line 5"));
	});

	it("is still there after you fold the file", () => {
		choose("line 4");
		write(noteBox(), "Not done");
		show({ isUnfolded: false });
		show();
		choose("line 4");

		expect(noteBox()?.value).toBe("Not done");
	});

	it("is kept, not added, when the text would be too long", () => {
		write(request(), "a".repeat(ANSWER_LIMIT - 5));
		choose("line 4");
		write(noteBox(), "One more");

		expect(document.body.textContent).toContain("too long");
		expect(button("Add note")?.disabled).toBe(true);
		expect(noteBox()?.value).toBe("One more");
	});

	it("can't join a request you already sent", async () => {
		write(request(), "Add a test.");
		await press("Ask for changes");
		choose("line 4");
		write(noteBox(), "One more");

		expect(document.body.textContent).toContain("already sent");
		expect(button("Add note")?.disabled).toBe(true);
	});

	it("is not offered where you can't ask for changes", () => {
		show({ latest: { ...ready, needsYou: false } });

		expect(lines()).toEqual([]);
	});

	it("is one stop of the Tab key, and the arrows go from line to line", () => {
		lines()[0]?.focus();
		act(() => {
			document.activeElement?.dispatchEvent(
				new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }),
			);
		});

		expect(lines().map((line) => line.tabIndex)).toEqual([0, -1, -1]);
		expect(document.activeElement).toBe(lines()[1]);
	});

	it("quotes code so that nothing in it acts on GitHub", () => {
		const line = { kind: "added", number: 1, text: "\tconst a = `@you`;" } as const;

		expect(noteOn("a.ts", line, "Why?")).toBe("`a.ts`, line 1, `` const a = `@you`; ``:\nWhy?");
	});
});
