import { z } from "zod";

// The events Mira uses from `~/.factory/deliveries/<id>/events.jsonl`, with only the fields it needs.
// The factory writes them (nass59/factory, ADR 0011 there); any other type is skipped, see `knownTypes`.
const ts = z.iso.datetime();
const ref = { project: z.string().min(1), ticket: z.string().min(1), branch: z.string().min(1) };

export const factoryEventSchema = z.discriminatedUnion("type", [
	z.object({
		ts,
		type: z.literal("delivery.started"),
		...ref,
		// The factory process that runs it. Logs from before 2026-12-21 have none.
		pid: z.number().int().positive().optional(),
		// Logs from before 2026-12-24 have no caps, and no model or skills below (factory#106).
		caps: z.object({ dayUsd: z.number(), deliveriesPerDay: z.number() }).optional(),
		// The Blueprint it runs: where it starts by default, and its stages in order, each with where it can go next, or
		// "end". Logs from before 2026-12-30 have neither (factory#167).
		start: z.string().min(1).optional(),
		stages: z
			.array(
				z.object({ name: z.string().min(1), to: z.array(z.object({ stage: z.string().min(1) })) }),
			)
			.optional(),
	}),
	z.object({ ts, type: z.literal("delivery.refused"), ...ref, why: z.string().nullish() }),
	z.object({
		ts,
		type: z.literal("run.started"),
		stage: z.string().min(1),
		model: z.string().optional(),
		skills: z.array(z.string()).optional(),
	}),
	z.object({ ts, type: z.literal("run.activity"), tool: z.string(), summary: z.string() }),
	z.object({
		ts,
		type: z.literal("run.finished"),
		costUsd: z.number().nonnegative().nullish(),
		next: z.string().nullish(),
		failure: z.string().nullish(),
		// The agent's report, in Markdown.
		summary: z.string().nullish(),
		// Only triage's, and only since 2026-12-26 (factory#114). Null for one it did not give.
		points: z.number().nullish(),
		pointsWhy: z.string().nullish(),
		risk: z.string().nullish(),
		riskWhy: z.string().nullish(),
	}),
	z.object({
		ts,
		type: z.literal("checks.finished"),
		checks: z.array(z.object({ check: z.string(), ok: z.boolean() })),
	}),
	// Triage found the issue too big, and the factory created these smaller ones. They may be fewer than planned.
	z.object({ ts, type: z.literal("slices.created"), tickets: z.array(z.string().min(1)) }),
	z.object({ ts, type: z.literal("delivery.paused"), until: ts }),
	z.object({
		ts,
		type: z.literal("pr.opened"),
		number: z.number().int().nonnegative(),
		// Logs from before the factory opened drafts have none (factory#118).
		draft: z.boolean().optional(),
	}),
	// CI is green, so the factory marked its draft ready for review.
	z.object({ ts, type: z.literal("pr.ready") }),
	// CI failed on its draft: the factory reran the failed jobs, or handed the pull request back (factory#119).
	z.object({ ts, type: z.literal("ci.rerun") }),
	z.object({ ts, type: z.literal("ci.failed") }),
	z.object({
		ts,
		type: z.literal("delivery.finished"),
		outcome: z.enum(["done", "needs_info", "handed_back", "failed", "stopped"]),
		error: z.string().nullish(),
	}),
	z.object({
		ts,
		type: z.literal("gate.decided"),
		decision: z.enum(["approved", "abandoned"]),
		pullRequest: z.object({ number: z.number() }).optional(),
	}),
]);

export type FactoryEvent = z.infer<typeof factoryEventSchema>;

// One try's log. The core sends the recent ones as they are, so the UI can compute any moment of them.
export const logSchema = z.object({ id: z.string(), events: z.array(factoryEventSchema) });

export type Log = z.infer<typeof logSchema>;

export const knownTypes: ReadonlySet<string> = new Set(
	factoryEventSchema.options.map((option) => option.shape.type.value),
);
