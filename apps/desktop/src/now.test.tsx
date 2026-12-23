import type { Task } from "@mira/contract/api";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import type { CoreStatus } from "./core-connection.ts";
import { Now } from "./now.tsx";
import { at, passed, step, task } from "./test-tasks.ts";

function screen(tasks: Task[], problems: string[] = [], status: CoreStatus = "connected") {
	const html = renderToStaticMarkup(
		<Now status={status} snapshot={{ tasks, problems }} now={Date.parse(at(30))} />,
	);

	return { html, text: html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ") };
}

describe("Now", () => {
	it("shows running tasks, and links to GitHub", () => {
		const { html, text } = screen([task({ steps: [step("triage", 29)] })]);

		expect(text).toContain("1 task running");
		expect(html).toContain('href="https://github.com/acme/shop/issues/7"');
	});

	it("lists the tasks finished today, newest first, and not older ones", () => {
		const done = (issue: string, end: number) =>
			task({
				id: issue,
				issue,
				state: "merged",
				endedAt: at(end),
				pullRequest: Number(issue) + 1,
				steps: [passed("implement", 0, end, 2, "end")],
			});
		const { text } = screen([done("1", -2 * 24 * 60), done("2", 5), done("3", 9)]);

		expect(text).toContain("Nothing is running");
		expect(text).toMatch(/Merged.*Issue # ?3.*PR # ?4.*Merged.*Issue # ?2/);
		expect(text).not.toMatch(/Issue # ?1\b/);
		expect(text).toContain("Spent today $4.00");
	});

	it("keeps an interrupted task in sight without counting it as running", () => {
		const { text } = screen([task({ state: "interrupted", steps: [step("implement", 1)] })]);

		expect(text).toContain("Nothing is running");
		expect(text).toContain("The factory stopped while this ran");
	});

	it("says when a log can't be read, and when the core is gone, without hiding the tasks", () => {
		const { text } = screen([task()], ["The log of task b can't be opened"], "disconnected");

		expect(text).toContain("The log of task b can&#x27;t be opened");
		expect(text).toContain("This screen may be out of date");
		expect(text).toContain("1 task running");
	});

	it("shows words from a log as text, never as markup", () => {
		const lastAction = { at: at(29), tool: "Bash", summary: "<img src=x onerror=alert(1)>" };
		const { html } = screen([task({ steps: [step("implement", 1, { lastAction })] })]);

		expect(html).not.toContain("<img");
	});
});
