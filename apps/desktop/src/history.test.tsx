import type { Try } from "@mira/contract/api";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { History } from "./history.tsx";
import { at, passed, step, aTry } from "./test-tries.ts";

const DAY = 24 * 60;

function history(tries: Try[]) {
	const html = renderToStaticMarkup(
		<History tries={tries} now={Date.parse(at(30))} onOpen={() => {}} />,
	);

	return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

const old = aTry({
	id: "old",
	issue: "1",
	project: "acme/notes",
	state: "merged",
	startedAt: at(-2 * DAY),
	endedAt: at(-2 * DAY + 9),
	steps: [
		passed("implement", -2 * DAY, -2 * DAY + 8, 2, "review"),
		passed("review", -2 * DAY + 8, -2 * DAY + 9, 0.5, "end"),
	],
});

const recent = aTry({
	id: "recent",
	issue: "2",
	state: "review",
	endedAt: at(5),
	steps: [passed("implement", 0, 5, 4, "end")],
});

describe("History", () => {
	it("adds up the same steps by project, by step and by day", () => {
		const text = history([old, recent]);

		expect(text).toContain("2 tasks, $6.50");
		expect(text).toMatch(/Cost by project shop \$4\.00 notes \$2\.50/);
		expect(text).toMatch(/Cost by step Implement \$6\.00 Review \$0\.50/);
		expect(text).toMatch(/Cost by day Today \$4\.00 Tue,? 13 January \$2\.50/);
	});

	it("lists every task under the day it started, newest first", () => {
		expect(history([old, recent])).toMatch(
			/Today 1 PR to review Issue #2 .*\$4\.00 5m, started .*13 January 1 Merged Issue #1 .*\$2\.50 9m, started/,
		);
	});

	it("shows an issue once, on the day of its latest try, with the cost of all its tries", () => {
		const again = { ...recent, issue: old.issue, project: old.project };
		const text = history([old, again]);

		expect(text).toContain("1 task, $6.50");
		expect(text).toMatch(/Today 1 PR to review Issue #1 .*\$6\.50, 2 tries 5m, started/);
		expect(text).not.toContain("Merged");
		// The money was still spent on both days.
		expect(text).toMatch(/Cost by day Today \$4\.00 Tue,? 13 January \$2\.50/);
	});

	it("says when a cost was never logged, wherever it adds up", () => {
		const cut = aTry({
			id: "cut",
			issue: "3",
			state: "stopped",
			endedAt: at(9),
			steps: [step("review", 5)],
		});
		const text = history([recent, cut]);

		expect(text).toContain("2 tasks, $4.00 + unknown");
		expect(text).toContain("The cost of 1 step was never logged");
		expect(text).toMatch(/Cost by step Implement \$4\.00 Review cost unknown/);
		expect(text).toMatch(/Cost by day Today \$4\.00 \+ unknown/);
	});

	it("does not call the cost of a step that still runs unknown", () => {
		const text = history([
			aTry({ steps: [passed("triage", 0, 1, 0.25, "implement"), step("implement", 1)] }),
		]);

		expect(text).toContain("1 task, $0.25 ");
		expect(text).toContain("$0.25 + this step");
		expect(text).not.toContain("unknown");
	});

	it("shows the cost of the latest 14 days, and still counts older ones in the total", () => {
		const days = Array.from({ length: 16 }, (_, index) => {
			const start = (index - 15) * DAY;
			const steps = [passed("implement", start, start + 1, 1, "end")];

			return aTry({ issue: `${index}`, startedAt: at(start), endedAt: at(start + 1), steps });
		});
		const text = history(days);
		const byDay = text.slice(text.indexOf("Cost by day"), text.indexOf("Today 1"));

		expect(text).toContain("16 tasks, $16.00");
		expect(byDay).toContain("latest 14");
		expect(byDay.match(/\$1\.00/g)).toHaveLength(14);
	});

	it("says so when there is no task", () => {
		expect(history([])).toContain("No task yet");
	});
});
