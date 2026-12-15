import {
	type Feature,
	featureListSchema,
	type Project,
	projectListSchema,
	projectSchema,
	type RequestFeatureRequest,
} from "@mira/contract/api";
import { type MiraEvent, eventSchema } from "@mira/contract/events";
import type { Handshake } from "@mira/contract/handshake";
import type { z } from "zod";

export type CoreApi = ReturnType<typeof coreApi>;

// The core's HTTP API (ADR-0012). Every response is parsed: the core is another process.
export function coreApi({ port, token }: Handshake) {
	const base = `http://127.0.0.1:${port}`;

	async function send<T>(schema: z.ZodType<T>, method: string, path: string, body?: unknown) {
		const response = await fetch(base + path, {
			method,
			headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
			body: body === undefined ? undefined : JSON.stringify(body),
		});
		const text = await response.text();

		if (!response.ok) {
			throw new Error(text.startsWith("{") ? JSON.parse(text).error : text);
		}

		return schema.parse(JSON.parse(text));
	}

	return {
		listProjects: (): Promise<Project[]> => send(projectListSchema, "GET", "/projects"),
		addProject: (repoPath: string): Promise<Project> =>
			send(projectSchema, "POST", "/projects", { repoPath }),
		listFeatures: (projectId: string): Promise<Feature[]> =>
			send(featureListSchema, "GET", `/projects/${encodeURIComponent(projectId)}/features`),
		requestFeature: (projectId: string, request: RequestFeatureRequest): Promise<MiraEvent> =>
			send(eventSchema, "POST", `/projects/${encodeURIComponent(projectId)}/features`, request),
		// Calls `onChange` when the stream opens or reopens, and on each event. EventSource retries
		// by itself and resumes from the last seq it got (Last-Event-ID).
		watchProject(projectId: string, onChange: () => void): () => void {
			const source = new EventSource(
				`${base}/projects/${encodeURIComponent(projectId)}/events?token=${encodeURIComponent(token)}`,
			);

			source.addEventListener("open", onChange);
			source.addEventListener("message", onChange);

			return () => source.close();
		},
	};
}
