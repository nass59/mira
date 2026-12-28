import type { StepDetail, Try, TryDetail } from "@mira/contract/api";
import { tasksOf } from "@mira/core/tasks";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { Markdown } from "./markdown.tsx";
import { Story } from "./task-story.tsx";
import { at, passed, step, aTry } from "./test-tries.ts";

const stepDetail = (more: Partial<StepDetail> = {}): StepDetail => ({
	failure: null,
	report: null,
	checks: [],
	actions: [],
	...more,
});

function storyOf(tries: Try[], details: ReadonlyMap<string, TryDetail> = new Map()) {
	const now = Date.parse(at(30));

	return renderToStaticMarkup(
		<>
			{tasksOf(tries).map((task) => (
				<Story key={task.key} task={task} details={details} now={now} heading={<h2>Title</h2>} />
			))}
		</>,
	);
}

const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

const story = (shown: Try, detail?: TryDetail) =>
	textOf(storyOf([shown], detail && new Map([[shown.id, detail]])));

describe("the story of a task", () => {
	it("tells each step's outcome, time, cost, report, checks and actions", () => {
		const text = story(
			aTry({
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

		expect(story(aTry(), { reason: null, estimate, steps: [] })).toMatch(
			/Points 5 Two screens change\. Risk login It touches the session\./,
		);
	});

	it("says when triage gave no points", () => {
		const estimate = { points: null, pointsWhy: null, risk: "none", riskWhy: null };

		expect(story(aTry(), { reason: null, estimate, steps: [] })).toMatch(
			/Points not given Risk none/,
		);
	});

	describe("with several tries", () => {
		const refused = aTry({ id: "a", state: "handed_back", endedAt: at(0) });
		const opened = aTry({
			id: "b",
			state: "merged",
			startedAt: at(1),
			endedAt: at(9),
			pullRequest: 8,
			steps: [step("implement", 1, { endedAt: at(9), costUsd: 2, next: "end", skills: ["tdd"] })],
		});
		const round = aTry({
			...opened,
			id: "c",
			startedAt: at(20),
			endedAt: at(25),
			steps: [step("implement", 20, { endedAt: at(25), costUsd: 1, next: "end", skills: ["qa"] })],
		});
		const estimate = { points: 3, pointsWhy: null, risk: "none", riskWhy: null };
		const html = storyOf(
			[refused, opened, round],
			new Map([
				["a", { reason: "the daily limit", estimate: null, steps: [] }],
				["b", { reason: null, estimate, steps: [stepDetail()] }],
				["c", { reason: null, estimate: null, steps: [stepDetail()] }],
			]),
		);
		const text = textOf(html);

		it("tells them oldest first, each with its start, result and cost", () => {
			expect(text).toMatch(
				/Try 1 \d\d:00 Handed back \$0\.00 .*: the daily limit No step has started.* Try 2 \d\d:01 Merged \$2\.00 .* Try 3 \d\d:20 Merged/,
			);
		});

		it("marks only the try that updates an earlier one's pull request as a change round", () => {
			expect(text.match(/Change round/g)).toHaveLength(1);
			expect(text).toMatch(/Try 3 .*Change round on PR # ?8 \$1\.00/);
		});

		it("opens the latest and folds the others", () => {
			const folds = html.match(/<details[^>]*><summary><strong>Try/g);

			expect(folds?.map((tag) => tag.includes("open"))).toEqual([false, false, true]);
		});

		it("adds up the cost and the skills of all, and keeps the last estimate given", () => {
			expect(text).toContain("$3.00, 3 tries");
			expect(text).toMatch(
				/Cost \$3\.00 Implement \$3\.00 Skills the agent opened tdd, qa Points 3/,
			);
		});
	});

	it("does not number the try of a task that had one", () => {
		expect(story(aTry({ steps: [step("implement", 0)] }))).not.toMatch(/Try 1|1 tries/);
	});

	it("leaves points and risk out for a log without them", () => {
		expect(story(aTry(), { reason: null, estimate: null, steps: [] })).not.toMatch(/Points|Risk/);
	});

	it("shows a running step as working, and one cut short as stopped", () => {
		const steps = [step("implement", 0), step("implement", 5)];

		expect(story(aTry({ steps }))).toMatch(/Stopped before it ended.*Working now/);
	});

	it("dates a task that ended on another day", () => {
		expect(story(aTry({ state: "merged", endedAt: at(-2 * 24 * 60) }))).toMatch(
			/Merged , ended 13 January at \d\d:\d\d/,
		);
	});

	it("says why a task without steps ended", () => {
		const text = story(aTry({ state: "handed_back", endedAt: at(0) }), {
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
