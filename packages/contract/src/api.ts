import { z } from "zod";
import { featureRequestedPayload } from "./events.ts";

// Request and response bodies of the core's HTTP API (design doc, APIs and contracts).
export const addProjectRequest = z.object({ repoPath: z.string().min(1) });

export const requestFeatureRequest = featureRequestedPayload;

export const projectSchema = z.object({
	id: z.string(),
	name: z.string(),
	repoPath: z.string(),
});

export const featureSchema = z.object({
	id: z.string(),
	title: z.string(),
	description: z.string(),
	state: z.literal("requested"),
	requestedAt: z.string(),
});

export const projectListSchema = z.array(projectSchema);

export const featureListSchema = z.array(featureSchema);

export type AddProjectRequest = z.infer<typeof addProjectRequest>;
export type RequestFeatureRequest = z.infer<typeof requestFeatureRequest>;
export type Project = z.infer<typeof projectSchema>;
export type Feature = z.infer<typeof featureSchema>;
