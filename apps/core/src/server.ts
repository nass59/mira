import { timingSafeEqual } from "node:crypto";
import { answerSchema, commitSchema, contentIdSchema, mergeSchema } from "@mira/contract/api";
import type { AnswerTo } from "./answers.ts";
import type { ChangesOf } from "./changes.ts";
import type { CloseOf } from "./closes.ts";
import type { FactoryLogs } from "./factory-logs.ts";
import type { AboutOf, ChecksOf, DescriptionOf, FileOf, PreviewsOf, ReviewsOf } from "./github.ts";
import type { IconOf } from "./icons.ts";
import type { Merges } from "./merges.ts";
import type { QueueOf } from "./queues.ts";

type Options = {
	token: string;
	allowedOrigins: ReadonlySet<string>;
	logs: FactoryLogs;
	about: AboutOf;
	icon: IconOf;
	changes: ChangesOf;
	previews: PreviewsOf;
	checks: ChecksOf;
	reviews: ReviewsOf;
	description: DescriptionOf;
	file: FileOf;
	answer: AnswerTo;
	revise: AnswerTo;
	merges: Merges;
	close: CloseOf;
	queue: QueueOf;
	heartbeatMs?: number;
};

export type Handler = (request: Request, port: number) => Promise<Response>;

// A plain fetch handler, so tests call it without Bun. The four guards come from ADR-0012.
export function createHandler({
	token,
	allowedOrigins,
	logs,
	about,
	icon,
	changes,
	previews,
	checks,
	reviews,
	description,
	file,
	answer,
	revise,
	merges,
	close,
	queue,
	heartbeatMs = 5_000,
}: Options): Handler {
	const expected = Buffer.from(token);
	const questions: Record<string, Question> = {
		changes,
		previews,
		checks,
		reviews,
		descriptions: description,
		merges: merges.offer,
	};

	function hasToken(request: Request): boolean {
		const header = request.headers.get("authorization")?.replace(/^Bearer /, "");
		const given = Buffer.from(header || new URL(request.url).searchParams.get("token") || "");

		return given.length === expected.length && timingSafeEqual(given, expected);
	}

	async function respond(request: Request): Promise<Response> {
		const { pathname, searchParams } = new URL(request.url);

		// The only things Mira can be told to do (ADR-0023, ADR-0024, ADR-0025).
		if (request.method === "POST") {
			const [, action, project = "", number] = ACTION.exec(pathname) ?? [];

			switch (action) {
				case "answers":
					return actionResponse(request, answerSchema, (given) =>
						answer(project, Number(number), given),
					);
				case "revisions":
					return actionResponse(request, answerSchema, (given) =>
						revise(project, Number(number), given),
					);
				case "merges":
					return actionResponse(request, mergeSchema, (given) =>
						merges.merge(project, Number(number), given),
					);
				case "closes":
					return Response.json(await close(project, Number(number)));
				case "queue":
					return Response.json(await queue(project, Number(number)));
				default:
					return notFound();
			}
		}

		const [, kind, named] = (request.method === "GET" && PROJECT.exec(pathname)) || [];

		if (named !== undefined) {
			return gitHubResponse(() => (kind === "icons" ? icon(named) : about(named)));
		}

		const [, home = "", id] = (request.method === "GET" && FILE.exec(pathname)) || [];

		if (id !== undefined) {
			return contentIdSchema.safeParse(id).success
				? gitHubResponse(() => file(home, id))
				: new Response("Bad request", { status: 400 });
		}

		const asked = request.method === "GET" ? PULL_REQUEST.exec(pathname) : null;

		if (asked === null) {
			return route(request, logs, heartbeatMs);
		}

		const [, name = "", project = "", number] = asked;
		const ask = questions[name] ?? changes;
		// The commit you last read. It goes into a path of GitHub's API too.
		const since = commitSchema.nullable().safeParse(searchParams.get("since"));

		return since.success
			? gitHubResponse(() => ask(project, Number(number), since.data))
			: new Response("Bad request", { status: 400 });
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

// Such as `/projects/owner/repo`.
const PROJECT = /^\/(projects|icons)\/([\w.-]+\/[\w.-]+)$/;

// Such as `/files/owner/repo/` and the id of its content.
const FILE = /^\/files\/([\w.-]+\/[\w.-]+)\/([^/]+)$/;

// Such as `/changes/owner/repo/12`. The name goes into a path of GitHub's API, so only its own characters pass.
const PULL_REQUEST =
	/^\/(changes|previews|checks|reviews|descriptions|merges)\/([\w.-]+\/[\w.-]+)\/(\d+)$/;

type Question = (project: string, pullRequest: number, since: string | null) => Promise<unknown>;

// `/answers/owner/repo/7` or `/queue/…` for an issue, and `/revisions/owner/repo/12`, `/merges/…` or `/closes/…` for a pull request.
const ACTION = /^\/(answers|revisions|merges|closes|queue)\/([\w.-]+\/[\w.-]+)\/(\d+)$/;

type Schema<T> = {
	safeParse: (body: unknown) => { success: true; data: T } | { success: false };
};

async function actionResponse<T>(
	request: Request,
	schema: Schema<T>,
	act: (given: T) => Promise<unknown>,
): Promise<Response> {
	const given = schema.safeParse(await request.json().catch(() => undefined));

	return given.success
		? Response.json(await act(given.data))
		: new Response("Bad request", { status: 400 });
}

async function gitHubResponse(ask: () => Promise<unknown>): Promise<Response> {
	try {
		return Response.json(await ask());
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
