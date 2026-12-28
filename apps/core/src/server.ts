import { timingSafeEqual } from "node:crypto";
import { answerSchema } from "@mira/contract/api";
import type { AnswerTo } from "./answers.ts";
import type { ChangesOf } from "./changes.ts";
import type { FactoryLogs } from "./factory-logs.ts";
import type { PreviewsOf } from "./github.ts";

type Options = {
	token: string;
	allowedOrigins: ReadonlySet<string>;
	logs: FactoryLogs;
	changes: ChangesOf;
	previews: PreviewsOf;
	answer: AnswerTo;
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
	answer,
	heartbeatMs = 5_000,
}: Options): Handler {
	const expected = Buffer.from(token);

	function hasToken(request: Request): boolean {
		const header = request.headers.get("authorization")?.replace(/^Bearer /, "");
		const given = Buffer.from(header || new URL(request.url).searchParams.get("token") || "");

		return given.length === expected.length && timingSafeEqual(given, expected);
	}

	async function respond(request: Request): Promise<Response> {
		const { pathname } = new URL(request.url);

		// The only thing Mira can be told to do (ADR-0023).
		if (request.method === "POST") {
			const [, project, issue] = ANSWER.exec(pathname) ?? [];

			return project === undefined ? notFound() : answerResponse(request, answer, project, issue);
		}

		const asked = request.method === "GET" ? PULL_REQUEST.exec(pathname) : null;

		return asked === null
			? route(request, logs, heartbeatMs)
			: gitHubResponse(
					asked[1] === "previews" ? previews : changes,
					asked[2] ?? "",
					Number(asked[3]),
				);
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

		const response = await respond(request);

		for (const [name, value] of Object.entries(cors)) {
			response.headers.set(name, value);
		}

		return response;
	};
}

const TRY = "/tries/";

// `/changes/owner/repo/12` or `/previews/owner/repo/12`. The name goes into a path of GitHub's API, so only its own characters pass.
const PULL_REQUEST = /^\/(changes|previews)\/([\w.-]+\/[\w.-]+)\/(\d+)$/;

// `/answers/owner/repo/7`
const ANSWER = /^\/answers\/([\w.-]+\/[\w.-]+)\/(\d+)$/;

async function answerResponse(
	request: Request,
	answer: AnswerTo,
	project: string,
	issue: string | undefined,
): Promise<Response> {
	const given = answerSchema.safeParse(await request.json().catch(() => undefined));

	return given.success
		? Response.json(await answer(project, Number(issue), given.data))
		: new Response("Not an answer", { status: 400 });
}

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
