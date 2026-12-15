import { timingSafeEqual } from "node:crypto";
import { addProjectRequest, requestFeatureRequest } from "@mira/contract/api";
import type { MiraEvent } from "@mira/contract/events";
import { ProjectError, type ProjectLog, type Projects } from "@mira/core/projects";
import type { z } from "zod";

type Options = {
	token: string;
	allowedOrigins: ReadonlySet<string>;
	projects: Projects;
	heartbeatMs?: number;
};

export type Handler = (request: Request, port: number) => Promise<Response>;

// A plain fetch handler, so tests call it without Bun. The four guards come from ADR-0012.
export function createHandler({
	token,
	allowedOrigins,
	projects,
	heartbeatMs = 5_000,
}: Options): Handler {
	const expected = Buffer.from(token);

	function hasToken(request: Request): boolean {
		const header = request.headers.get("authorization")?.replace(/^Bearer /, "");
		const given = Buffer.from(header || new URL(request.url).searchParams.get("token") || "");

		return given.length === expected.length && timingSafeEqual(given, expected);
	}

	return async (request, port) => {
		const origin = request.headers.get("origin");
		// A browser always sends Host; it differs when a page reaches us through DNS rebinding.
		const host = request.headers.get("host") ?? new URL(request.url).host;

		if (host !== `127.0.0.1:${port}` || (origin !== null && !allowedOrigins.has(origin))) {
			return new Response("Forbidden", { status: 403 });
		}

		const cors: Record<string, string> =
			origin === null ? {} : { "access-control-allow-origin": origin, vary: "Origin" };

		if (request.method === "OPTIONS") {
			return new Response(null, {
				status: 204,
				headers: {
					...cors,
					"access-control-allow-headers": "authorization, content-type, last-event-id",
				},
			});
		}

		if (!hasToken(request)) {
			return new Response("Unauthorized", { status: 401, headers: cors });
		}

		const response = await route(request, projects, heartbeatMs);

		for (const [name, value] of Object.entries(cors)) {
			response.headers.set(name, value);
		}

		return response;
	};
}

async function route(request: Request, projects: Projects, heartbeatMs: number): Promise<Response> {
	const { method } = request;
	const [collection, projectId, resource, ...rest] = new URL(request.url).pathname
		.split("/")
		.filter(Boolean);

	if (collection === "health" && projectId === undefined && method === "GET") {
		return Response.json({ status: "ok" });
	}

	if (collection === "events" && projectId === undefined && method === "GET") {
		return eventStream(heartbeatMs, (send) => send("event: ready\ndata: {}\n\n"));
	}

	if (collection !== "projects" || rest.length > 0) {
		return notFound();
	}

	if (projectId === undefined) {
		if (method === "GET") {
			return Response.json(projects.list());
		}

		if (method === "POST") {
			const body = await parseBody(request, addProjectRequest);

			if (body instanceof Response) {
				return body;
			}

			try {
				return Response.json(projects.add(body.repoPath), { status: 201 });
			} catch (error) {
				if (error instanceof ProjectError) {
					return badRequest(error.message);
				}

				throw error;
			}
		}

		return notFound();
	}

	const log = projects.log(projectId);

	if (log === undefined) {
		return notFound();
	}

	if (resource === "features" && method === "GET") {
		return Response.json(log.features());
	}

	if (resource === "features" && method === "POST") {
		const body = await parseBody(request, requestFeatureRequest);

		return body instanceof Response
			? body
			: Response.json(log.requestFeature(body), { status: 201 });
	}

	if (resource === "events" && method === "GET") {
		return projectEvents(request, log, heartbeatMs);
	}

	return notFound();
}

// Resumes after `Last-Event-ID` (a seq) when the browser reconnects, else starts at the head.
function projectEvents(request: Request, log: ProjectLog, heartbeatMs: number): Response {
	const lastEventId = request.headers.get("last-event-id");
	const after = lastEventId === null ? log.head() : Number(lastEventId);

	if (!Number.isSafeInteger(after) || after < 0) {
		return badRequest("Last-Event-ID must be an event seq");
	}

	return eventStream(heartbeatMs, (send) => {
		const sendEvent = (event: MiraEvent) =>
			send(`id: ${event.seq}\ndata: ${JSON.stringify(event)}\n\n`);

		// Reading the backlog and subscribing in the same tick leaves no gap and no duplicate:
		// appends are synchronous, so none can land in between.
		for (const event of log.read(after)) {
			sendEvent(event);
		}

		return log.subscribe(sendEvent);
	});
}

// `start` writes the first messages and returns what to undo when the client goes away.
function eventStream(
	heartbeatMs: number,
	start: (send: (chunk: string) => void) => (() => void) | void,
): Response {
	const encoder = new TextEncoder();
	let stop = () => {};

	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			const send = (chunk: string) => {
				try {
					controller.enqueue(encoder.encode(chunk));
				} catch {
					stop();
				}
			};

			send("retry: 1000\n\n");

			const unsubscribe = start(send);
			const timer = setInterval(() => send(": ping\n\n"), heartbeatMs);

			stop = () => {
				clearInterval(timer);
				unsubscribe?.();
			};
		},
		cancel() {
			stop();
		},
	});

	return new Response(body, {
		headers: { "content-type": "text/event-stream", "cache-control": "no-store" },
	});
}

async function parseBody<T>(request: Request, schema: z.ZodType<T>): Promise<T | Response> {
	let json: unknown;

	try {
		json = await request.json();
	} catch {
		return badRequest("The body must be JSON");
	}

	const parsed = schema.safeParse(json);

	if (parsed.success) {
		return parsed.data;
	}

	const issue = parsed.error.issues[0];

	return badRequest(`${issue?.path.join(".") || "body"}: ${issue?.message}`);
}

function badRequest(message: string): Response {
	return Response.json({ error: message }, { status: 400 });
}

function notFound(): Response {
	return new Response("Not found", { status: 404 });
}
