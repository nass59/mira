import { z } from "zod";

// The envelope of ADR-0011. Payloads are validated on write and on read (ADR-0015).
const actorSchema = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("user") }),
	z.object({ kind: z.literal("system") }),
	z.object({ kind: z.literal("agent"), role: z.string().min(1), runId: z.string().min(1) }),
]);

const envelope = {
	id: z.string().min(1),
	seq: z.number().int().positive(),
	version: z.literal(1),
	occurredAt: z.iso.datetime(),
	actor: actorSchema,
	featureId: z.string().min(1).nullable(),
	causationId: z.string().min(1).nullable(),
};

export const projectAddedPayload = z.object({
	name: z.string().min(1),
	repoPath: z.string().min(1),
});

export const featureRequestedPayload = z.object({
	title: z.string().trim().min(1).max(200),
	description: z.string().trim().max(10_000),
});

export const eventSchema = z.discriminatedUnion("type", [
	z.object({ ...envelope, type: z.literal("project.added"), payload: projectAddedPayload }),
	z.object({ ...envelope, type: z.literal("feature.requested"), payload: featureRequestedPayload }),
]);

export type Actor = z.infer<typeof actorSchema>;
export type MiraEvent = z.infer<typeof eventSchema>;
export type EventType = MiraEvent["type"];
