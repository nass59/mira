import { z } from "zod";

// What the core tells the UI: facts from the logs. Ages, totals and "today" depend on the clock, so the UI adds them.
const at = z.iso.datetime();

export const stepSchema = z.object({
	stage: z.string(),
	startedAt: at,
	endedAt: at.nullable(),
	// Null while the step runs, and for a step stopped before it ended.
	costUsd: z.number().nullable(),
	// The stage it led to, or "end". Null when it did not pass.
	next: z.string().nullable(),
	lastAction: z.object({ at, tool: z.string(), summary: z.string() }).nullable(),
	// Only the ones the agent opened: the factory does not log the ones it starts with.
	skills: z.array(z.string()),
});

export const taskStates = [
	"working",
	"paused",
	// Its log has no end, and the factory process that ran it is gone.
	"interrupted",
	"review",
	"done",
	"needs_info",
	"handed_back",
	"failed",
	"stopped",
	"merged",
	"closed",
] as const;

// One Delivery of the factory: one try at one issue.
export const taskSchema = z.object({
	id: z.string(),
	project: z.string(),
	issue: z.string(),
	// Null until GitHub gave it.
	title: z.string().nullable(),
	state: z.enum(taskStates),
	startedAt: at,
	endedAt: at.nullable(),
	pausedUntil: at.nullable(),
	pullRequest: z.number().nullable(),
	// It ended, and waits for something only you can do on GitHub.
	needsYou: z.boolean(),
	steps: z.array(stepSchema),
});

// A labelled issue the factory has not started.
export const queuedIssueSchema = z.object({
	project: z.string(),
	issue: z.string(),
	title: z.string(),
});

export const snapshotSchema = z.object({
	// Oldest first.
	tasks: z.array(taskSchema),
	queue: z.array(queuedIssueSchema),
	// Projects without an answer from GitHub: not asked yet, unreachable, or unknown there.
	unread: z.array(z.string()),
	// What Mira could not read, in words for the user.
	problems: z.array(z.string()),
});

export type Step = z.infer<typeof stepSchema>;
export type Task = z.infer<typeof taskSchema>;
export type QueuedIssue = z.infer<typeof queuedIssueSchema>;
export type TaskState = Task["state"];
export type Snapshot = z.infer<typeof snapshotSchema>;
