import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { type TaskDetail, taskDetailSchema } from "@mira/contract/api";
import { describe, expect, it } from "vite-plus/test";
import { PID, PORT, request, startCore } from "./test-core.ts";

const at = (minute: number) => `2026-01-15T10:${String(minute).padStart(2, "0")}:00.000Z`;

const ref = { project: "acme/shop", ticket: "7", branch: "factory/7-a" };
const started = { ts: at(0), type: "delivery.started", ...ref, pid: PID };
const runStarted = (minute: number, stage: string) => ({
	ts: at(minute),
	type: "run.started",
	stage,
});

async function detailOf(core: ReturnType<typeof startCore>, id: string): Promise<TaskDetail> {
	const response = await core.handler(request(`/tasks/${id}`), PORT);

	return taskDetailSchema.parse(await response.json());
}

describe("the detail of one task", () => {
	it("gives each step its report, failure, checks and actions, in order", async () => {
		const core = startCore();
		const checks = [
			{ check: "lint", ok: true, ms: 5 },
			{ check: "test", ok: false, ms: 9, output: "1 failed" },
		];

		core.write(
			"task-a",
			started,
			runStarted(1, "triage"),
			{ ts: at(2), type: "run.finished", next: "implement", summary: "**Ready.**" },
			runStarted(3, "implement"),
			{ ts: at(4), type: "run.activity", tool: "Write", summary: "src/cart.ts" },
			{ ts: at(5), type: "checks.finished", checks },
			{ ts: at(5), type: "run.finished", failure: "checks failed: test", summary: "Done." },
			runStarted(6, "implement"),
		);

		expect(await detailOf(core, "task-a")).toEqual({
			reason: null,
			estimate: null,
			steps: [
				{ failure: null, report: "**Ready.**", checks: [], actions: [] },
				{
					failure: "checks failed: test",
					report: "Done.",
					checks: [
						{ name: "lint", ok: true },
						{ name: "test", ok: false },
					],
					actions: [{ at: at(4), tool: "Write", summary: "src/cart.ts" }],
				},
				{ failure: null, report: null, checks: [], actions: [] },
			],
		});
	});

	it.each([
		{ points: 5, pointsWhy: "Two screens.", risk: "login", riskWhy: "It changes the session." },
		{ points: null, risk: "none" },
	])("gives triage's points and risk: %o", async (given) => {
		const core = startCore();

		core.write(
			"task-a",
			started,
			runStarted(1, "triage"),
			{ ts: at(2), type: "run.finished", next: "implement", ...given },
			runStarted(3, "implement"),
			{ ts: at(4), type: "run.finished", next: "review" },
		);

		expect((await detailOf(core, "task-a")).estimate).toEqual({
			pointsWhy: null,
			riskWhy: null,
			...given,
		});
	});

	it("says why a task was refused, or broke off", async () => {
		const core = startCore();

		core.write("task-a", { ...started, type: "delivery.refused", why: "the daily limit" });
		core.write("task-b", started, {
			ts: at(1),
			type: "delivery.finished",
			outcome: "failed",
			error: "gh failed",
		});

		expect((await detailOf(core, "task-a")).reason).toBe("the daily limit");
		expect((await detailOf(core, "task-b")).reason).toBe("gh failed");
	});

	it.each(["nope", "..", "..%2Fsecret", "%2e%2e/secret", ""])(
		"finds nothing for the id %o",
		async (id) => {
			const core = startCore();

			core.write("task-a", started);
			writeFileSync(join(core.home, "events.jsonl"), `${JSON.stringify(started)}\n`);

			expect((await core.handler(request(`/tasks/${id}`), PORT)).status).toBe(404);
		},
	);
});
