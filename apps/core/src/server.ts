import { timingSafeEqual } from "node:crypto";

type Options = {
	token: string;
	allowedOrigins: ReadonlySet<string>;
	heartbeatMs?: number;
};

export type Handler = (request: Request, port: number) => Response;

// A plain fetch handler, so tests call it without Bun. The four guards come from ADR-0012.
export function createHandler({ token, allowedOrigins, heartbeatMs = 5_000 }: Options): Handler {
	const expected = Buffer.from(token);

	function hasToken(request: Request): boolean {
		const header = request.headers.get("authorization")?.replace(/^Bearer /, "");
		const given = Buffer.from(header || new URL(request.url).searchParams.get("token") || "");

		return given.length === expected.length && timingSafeEqual(given, expected);
	}

	return (request, port) => {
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

		const { pathname } = new URL(request.url);

		if (request.method === "GET" && pathname === "/health") {
			return Response.json({ status: "ok" }, { headers: cors });
		}

		if (request.method === "GET" && pathname === "/events") {
			return new Response(eventStream(heartbeatMs), {
				headers: { ...cors, "content-type": "text/event-stream", "cache-control": "no-store" },
			});
		}

		return new Response("Not found", { status: 404, headers: cors });
	};
}

// For now the stream only proves the core is alive; domain events arrive with the event log (#3).
function eventStream(heartbeatMs: number): ReadableStream<Uint8Array> {
	const encoder = new TextEncoder();
	let timer: ReturnType<typeof setInterval> | undefined;

	return new ReadableStream({
		start(controller) {
			controller.enqueue(encoder.encode("event: ready\ndata: {}\n\n"));
			timer = setInterval(() => controller.enqueue(encoder.encode(": ping\n\n")), heartbeatMs);
		},
		cancel() {
			clearInterval(timer);
		},
	});
}
