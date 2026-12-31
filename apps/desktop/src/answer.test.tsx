// @vitest-environment happy-dom
import { ANSWER_LIMIT, type Sent, type Try } from "@mira/contract/api";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Answer } from "./answer.tsx";
import { KeepDrafts } from "./answers.tsx";
import { aTry } from "./test-tries.ts";

const asks = aTry({ state: "needs_info", needsYou: true });

let root: Root;
// What the core received, and what it says to the next one.
let received: { url: string; body: { id: string; text: string } }[];
let reply: () => Promise<Response>;

const says = (outcome: Sent["outcome"]) => {
	reply = async () => Response.json({ outcome });
};

beforeEach(() => {
	received = [];
	says("sent");
	vi.spyOn(console, "error").mockImplementation(() => {});
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	vi.stubGlobal("fetch", (url: string, init: { body: string }) => {
		received.push({ url, body: JSON.parse(init.body) });

		return reply();
	});
	root = createRoot(document.body.appendChild(document.createElement("div")));
	show(asks);
});

afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

function show(shown: Try) {
	act(() =>
		root.render(
			<KeepDrafts>
				<Answer key={shown.id} core={{ port: 1, token: "a" }} aTry={shown} />
			</KeepDrafts>,
		),
	);
}

const text = () => document.body.textContent;
const box = () => document.querySelector("textarea");
const button = () => document.querySelector<HTMLButtonElement>("button");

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

const press = () => act(async () => button()?.click());

describe("answering the factory", () => {
	it("says that the end may be missing once the text box is full", () => {
		write("a".repeat(ANSWER_LIMIT - 1));

		expect(text()).not.toContain("may be missing");

		write("a".repeat(ANSWER_LIMIT));

		expect(text()).toContain("the end of what you pasted may be missing");
	});

	it("puts you in its text box with A, until it is sent", async () => {
		const key = () => {
			const event = new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true });

			act(() => void document.body.dispatchEvent(event));
		};

		key();

		expect(document.activeElement).toBe(box());

		write("Keep both.");
		await press();
		box()?.blur();
		key();

		expect(box()).toBeNull();
	});

	it("sends what you wrote, once you press the button", async () => {
		expect(button()?.disabled).toBe(true);

		write("Keep both.");

		expect(button()?.textContent).toBe("Send answer and restart");
		expect(received).toEqual([]);

		button()?.focus();
		await press();

		expect(received).toMatchObject([
			{ url: "http://127.0.0.1:1/answers/acme/shop/7", body: { text: "Keep both." } },
		]);
		expect(text()).toBe("Answer sent. The factory can start issue #7 again.");
		// On the body, Enter would open the main link.
		expect(document.activeElement?.getAttribute("aria-label")).toBe("Answer");
	});

	it("ignores a second click while the first one is on its way", async () => {
		reply = () => new Promise(() => {});
		write("Keep both.");

		await press();
		await press();

		expect(received).toHaveLength(1);
		expect(text()).toContain("Sending your answer…");
	});

	it.each([
		["unconfirmed", "GitHub did not confirm your answer"],
		["only_commented", "Your answer is on the issue"],
	] as const)(
		"keeps the text as it was when it may be there (%s), and sends the same again",
		async (outcome, message) => {
			says(outcome);
			write("Keep both.");
			await press();

			expect(text()).toContain(message);
			expect(box()?.value).toBe("Keep both.");
			expect(box()?.readOnly).toBe(true);

			// It says nothing about the time before.
			says("not_sent");
			await press();

			expect(text()).toContain(message);

			says("sent");
			await press();

			expect(new Set(received.map(({ body }) => body.id)).size).toBe(1);
			expect(text()).toContain("Answer sent.");
		},
	);

	it.each([
		["not_sent", "nothing was sent"],
		["not_waiting", "no longer waits"],
	] as const)("lets you change the text when nothing was sent (%s)", async (outcome, message) => {
		says(outcome);
		write("Keep both.");
		await press();

		expect(text()).toContain(message);
		expect(box()?.value).toBe("Keep both.");
		expect(box()?.readOnly).toBe(false);
	});

	it("does not know what happened when the core does not answer", async () => {
		reply = () => Promise.reject(new Error("The core stopped"));
		write("Keep both.");
		await press();

		expect(text()).toContain("GitHub did not confirm your answer");
	});

	it("keeps what you wrote while you look at another task", () => {
		write("Keep both.");
		show(aTry({ id: "other", state: "review", needsYou: true }));

		expect(text()).toBe("");

		show(asks);

		expect(box()?.value).toBe("Keep both.");
	});

	it("shows nothing once the issue no longer waits", () => {
		show({ ...asks, needsYou: false });

		expect(text()).toBe("");
	});
});
