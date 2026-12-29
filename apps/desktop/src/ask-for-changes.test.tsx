// @vitest-environment happy-dom
import type { Sent, Try } from "@mira/contract/api";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { KeepDrafts } from "./answers.tsx";
import { AskForChanges } from "./ask-for-changes.tsx";
import { aTry } from "./test-tries.ts";

const ready = aTry({ state: "review", needsYou: true, pullRequest: 12 });

let root: Root;
let outcome: Sent["outcome"];
// What the core received.
let received: { url: string; body: { id: string; text: string } }[];

beforeEach(() => {
	received = [];
	outcome = "sent";
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
		received.push({ url, body: JSON.parse(init.body) });

		return Response.json({ outcome });
	});
	root = createRoot(document.body.appendChild(document.createElement("div")));
	show(ready);
});

afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
	vi.unstubAllGlobals();
});

function show(shown: Try) {
	act(() =>
		root.render(
			<KeepDrafts>
				<AskForChanges core={{ port: 1, token: "a" }} aTry={shown} />
			</KeepDrafts>,
		),
	);
}

const text = () => document.body.textContent;
const box = () => document.querySelector("textarea");
const press = () => act(async () => document.querySelector("button")?.click());

function write(value: string) {
	act(() => {
		// React listens to the value the browser sets, not to the property it replaced.
		Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
			box(),
			value,
		);
		box()?.dispatchEvent(new Event("input", { bubbles: true }));
	});
}

describe("asking for changes", () => {
	it("sends what you wrote, once you press the button that says so", async () => {
		write("Add a test.");

		expect(document.querySelector("button")?.textContent).toBe("Ask for changes");
		expect(received).toEqual([]);

		await press();

		expect(received).toMatchObject([
			{ url: "http://127.0.0.1:1/revisions/acme/shop/12", body: { text: "Add a test." } },
		]);
		expect(text()).toContain("Changes asked for.");
		expect(box()).toBeNull();
	});

	it("keeps your text after a failure, and sends the same request again", async () => {
		outcome = "unconfirmed";
		write("Add a test.");
		await press();

		expect(text()).toContain("GitHub did not confirm your comment");
		expect(box()?.value).toBe("Add a test.");

		outcome = "sent";
		await press();

		expect(received).toHaveLength(2);
		expect(received[1]).toEqual(received[0]);
	});

	it("is open with your text when you come back to it", () => {
		expect(document.querySelector("details")?.open).toBe(false);

		write("Add a test.");
		show({ ...ready, id: "other" });

		expect(document.querySelector("details")?.open).toBe(false);
		expect(box()?.value).toBe("");

		show(ready);

		expect(document.querySelector("details")?.open).toBe(true);
		expect(box()?.value).toBe("Add a test.");
	});

	it("is there for a change round that was cut short", () => {
		show({ ...ready, state: "interrupted" });

		expect(box()).not.toBeNull();
	});

	it.each([
		["has no pull request", { pullRequest: null, state: "failed" }],
		["does not wait for you", { needsYou: false, state: "ci" }],
		["asks a question", { state: "needs_info" }],
	] as const)("shows nothing for a task that %s", (_, change) => {
		show({ ...ready, ...change });

		expect(text()).toBe("");
	});
});
