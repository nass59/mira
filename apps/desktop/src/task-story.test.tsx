import type { StepDetail, Task, TaskDetail } from "@mira/contract/api";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { Markdown } from "./markdown.tsx";
import { Story } from "./task-story.tsx";
import { at, passed, step, task } from "./test-tasks.ts";

const stepDetail = (more: Partial<StepDetail> = {}): StepDetail => ({
	failure: null,
	report: null,
	checks: [],
	actions: [],
	...more,
});

function story(shown: Task, detail?: TaskDetail) {
	const now = Date.parse(at(30));
	const html = renderToStaticMarkup(
		<Story task={shown} detail={detail} now={now} heading={<h2>Title</h2>} />,
	);

	return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

describe("the story of a task", () => {
	it("tells each step's outcome, time, cost, report, checks and actions", () => {
		const text = story(
			task({
				state: "review",
				endedAt: at(12),
				steps: [
					passed("implement", 0, 8, 2, "review"),
					passed("review", 8, 9, 0.5, "implement"),
					step("implement", 9, {
						endedAt: at(12),
						costUsd: 1,
						skills: ["tdd"],
						model: "claude-opus-5-5",
						givenSkills: ["tdd", "ui-sdk"],
					}),
				],
			}),
			{
				reason: null,
				estimate: null,
				steps: [
					stepDetail({
						report: "Added **filters**.",
						checks: [
							{ name: "lint", ok: true },
							{ name: "test", ok: false },
						],
						actions: [{ at: at(3), tool: "Write", summary: "src/filters.ts" }],
					}),
					stepDetail(),
					stepDetail({ failure: "no commit" }),
				],
			},
		);

		expect(text).toMatch(/Implement Passed to review 8m \$2\.00/);
		expect(text).toMatch(/Checks failed: test Checks passed: lint .*Added filters/);
		expect(text).toMatch(/1 action .*Writing src\/filters\.ts/);
		expect(text).toMatch(/Review Sent back to implement 1m \$0\.50/);
		expect(text).toMatch(/Implement Failed: no commit 3m \$1\.00/);
		expect(text).toContain("Ran on claude-opus-5-5, starting with tdd, ui-sdk");
		expect(text).toMatch(/Cost \$3\.50 .*Implement \$3\.00 .*Review \$0\.50/);
		expect(text).toMatch(/Skills the agent opened tdd/);
	});

	it("shows triage's points and risk, with their reasons", () => {
		const estimate = {
			points: 5,
			pointsWhy: "Two screens change.",
			risk: "login",
			riskWhy: "It touches the session.",
		};

		expect(story(task(), { reason: null, estimate, steps: [] })).toMatch(
			/Points 5 Two screens change\. Risk login It touches the session\./,
		);
	});

	it("says when triage gave no points", () => {
		const estimate = { points: null, pointsWhy: null, risk: "none", riskWhy: null };

		expect(story(task(), { reason: null, estimate, steps: [] })).toMatch(
			/Points not given Risk none/,
		);
	});

	it("leaves points and risk out for a log without them", () => {
		expect(story(task(), { reason: null, estimate: null, steps: [] })).not.toMatch(/Points|Risk/);
	});

	it("shows a running step as working, and one cut short as stopped", () => {
		const steps = [step("implement", 0), step("implement", 5)];

		expect(story(task({ steps }))).toMatch(/Stopped before it ended.*Working now/);
	});

	it("dates a task that ended on another day", () => {
		expect(story(task({ state: "merged", endedAt: at(-2 * 24 * 60) }))).toMatch(
			/Merged , ended 13 January at \d\d:\d\d/,
		);
	});

	it("says why a task without steps ended", () => {
		const text = story(task({ state: "handed_back", endedAt: at(0) }), {
			reason: "the daily limit",
			estimate: null,
			steps: [],
		});

		expect(text).toMatch(/Handed back , ended \d\d:\d\d: the daily limit/);
		expect(text).toContain("No step has started");
	});
});

describe("an agent's report", () => {
	const render = (text: string) => renderToStaticMarkup(<Markdown text={text} />);

	it("is formatted, tables included", () => {
		const html = render("## Checks\n\n| a | b |\n|---|---|\n| `x` | **y** |");

		expect(html).toContain("<h2>Checks</h2>");
		expect(html).toContain("<td><code>x</code></td><td><strong>y</strong></td>");
	});

	it.each([
		"<script>alert(1)</script>",
		"<img src=x onerror=alert(1)>",
		"![shot](https://evil.example/pixel.png)",
		"[click](javascript:alert(1))",
		"<iframe src='https://evil.example'></iframe>",
	])("can't run code or load anything: %s", (text) => {
		expect(render(text)).not.toMatch(/<(script|img|iframe|a)\b/);
	});

	it("links to GitHub, and spells out any other address", () => {
		const html = render(
			"[PR](https://github.com/acme/shop/pull/8), [docs](https://nextjs.org/docs)",
		);

		expect(html).toContain('href="https://github.com/acme/shop/pull/8"');
		expect(html).toContain("docs (https://nextjs.org/docs)");
	});
});
