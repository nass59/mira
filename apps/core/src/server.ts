import { timingSafeEqual } from "node:crypto";
import type { ChangesOf } from "./changes.ts";
import type { FactoryLogs } from "./factory-logs.ts";
import type { PreviewsOf } from "./github.ts";

type Options = {
	token: string;
	allowedOrigins: ReadonlySet<string>;
	logs: FactoryLogs;
	changes: ChangesOf;
	previews: PreviewsOf;
	heartbeatMs?: number;
};

export type Handler = (request: Request, port: number) => Promise<Response>;

// A plain fetch handler, so tests call it without Bun. The four guards come from ADR-0012.
export function createHandler({
	token,
	allowedOrigins,
	logs,
	changes,
	previews,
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

		const asked =
			request.method === "GET" ? PULL_REQUEST.exec(new URL(request.url).pathname) : null;
		const response =
			asked === null
				? route(request, logs, heartbeatMs)
				: await gitHubResponse(
						asked[1] === "previews" ? previews : changes,
						asked[2] ?? "",
						Number(asked[3]),
					);

		for (const [name, value] of Object.entries(cors)) {
			response.headers.set(name, value);
		}

		return response;
	};
}

const TRY = "/tries/";

// `/changes/owner/repo/12` or `/previews/owner/repo/12`. The name goes into a path of GitHub's API, so only its own characters pass.
const PULL_REQUEST = /^\/(changes|previews)\/([\w.-]+\/[\w.-]+)\/(\d+)$/;

async function gitHubResponse(
	ask: ChangesOf | PreviewsOf,
	project: string,
	pullRequest: number,
): Promise<Response> {
	try {
		return Response.json(await ask(project, pullRequest));
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);

		return new Response("GitHub gave no answer", { status: 502 });
	}
}

function route(request: Request, logs: FactoryLogs, heartbeatMs: number): Response {
	const { pathname } = new URL(request.url);

	if (request.method !== "GET") {
		return notFound();
	}

	if (pathname.startsWith(TRY)) {
		const detail = logs.detail(pathname.slice(TRY.length));

		return detail === undefined ? notFound() : Response.json(detail);
	}

	switch (pathname) {
		case "/health":
			return Response.json({ status: "ok" });
		case "/tries":
			return Response.json(logs.snapshot());
		case "/recent":
			return Response.json(logs.recent());
		case "/events":
			// The UI refetches /tries on both events, so nothing is lost while it was away.
			return eventStream(heartbeatMs, (send) => {
				send("event: ready\ndata: {}\n\n");

				return logs.watch(() => send("event: changed\ndata: {}\n\n"));
			});
		default:
			return notFound();
	}
}

// `start` writes the first messages and returns what to undo when the client goes away.
function eventStream(
	heartbeatMs: number,
	start: (send: (chunk: string) => void) => () => void,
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
				unsubscribe();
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

function notFound(): Response {
	return new Response("Not found", { status: 404 });
}
