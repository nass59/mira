import type { StepDetail, TaskDetail } from "@mira/contract/api";
import type { FactoryEvent } from "@mira/contract/factory-log";

// Everything one task's log says about its steps, in the order `tasksFrom` lists them.
export function detailFrom(events: FactoryEvent[]): TaskDetail {
	const steps: StepDetail[] = [];
	let reason: string | null = null;
	let estimate: TaskDetail["estimate"] = null;

	for (const event of events) {
		if (event.type === "run.finished" && event.points !== undefined) {
			estimate = {
				points: event.points,
				pointsWhy: event.pointsWhy ?? null,
				risk: event.risk ?? null,
				riskWhy: event.riskWhy ?? null,
			};
		}

		switch (event.type) {
			case "run.started":
				steps.push({ failure: null, report: null, checks: [], actions: [] });
				break;
			case "delivery.refused":
				reason = event.why ?? null;
				break;
			case "delivery.finished":
				reason = event.error ?? null;
				break;
			default:
				applyToStep(steps.at(-1), event);
		}
	}

	return { reason, estimate, steps };
}

function applyToStep(step: StepDetail | undefined, event: FactoryEvent): void {
	if (step === undefined) {
		return;
	}

	switch (event.type) {
		case "run.activity":
			step.actions.push({ at: event.ts, tool: event.tool, summary: event.summary });
			break;
		case "checks.finished":
			step.checks = event.checks.map(({ check, ok }) => ({ name: check, ok }));
			break;
		case "run.finished":
			step.failure = event.failure ?? null;
			step.report = event.summary ?? null;
			break;
	}
}
