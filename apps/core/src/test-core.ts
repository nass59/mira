import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { MiraEvent } from "@mira/contract/events";
import { openProjects } from "@mira/core/projects";
import { createHandler, type Handler } from "./server.ts";

export const PORT = 51_234;
export const TOKEN = "a".repeat(43);
export const ORIGIN = "tauri://localhost";

// The real core over a fresh data folder, with Node's SQLite driver in place of Bun's (ADR-0010).
export function startCore(dataDir = mkdtempSync(join(tmpdir(), "mira-data-"))) {
	const projects = openProjects({ dataDir, openDb: (path) => new DatabaseSync(path) });

	return {
		dataDir,
		handler: createHandler({ token: TOKEN, allowedOrigins: new Set([ORIGIN]), projects }),
	};
}

export function request(
	path: string,
	headers: Record<string, string> = {},
	init: RequestInit = {},
): Request {
	return new Request(`http://127.0.0.1:${PORT}${path}`, {
		...init,
		headers: {
			host: `127.0.0.1:${PORT}`,
			origin: ORIGIN,
			authorization: `Bearer ${TOKEN}`,
			...headers,
		},
	});
}

// Reads an event stream until `done` holds, then disconnects.
export async function readUntil(
	reader: ReadableStreamDefaultReader<Uint8Array> | undefined,
	done: (received: string) => boolean,
): Promise<string> {
	const decoder = new TextDecoder();
	let received = "";

	while (reader !== undefined && !done(received)) {
		const { value } = await reader.read();

		received += decoder.decode(value);
	}

	await reader?.cancel();

	return received;
}

// A JSON call through the handler, with every guard satisfied.
export async function call(
	handler: Handler,
	method: string,
	path: string,
	body?: unknown,
): Promise<{ status: number; body: any }> {
	const init = body === undefined ? { method } : { method, body: JSON.stringify(body) };
	const response = await handler(request(path, { "content-type": "application/json" }, init), PORT);
	const text = await response.text();

	return {
		status: response.status,
		body: text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : text,
	};
}

export function newRepo(name = "photo-portfolio"): string {
	const repo = join(mkdtempSync(join(tmpdir(), "mira-repo-")), name);

	execFileSync("git", ["init", "--quiet", repo]);

	return repo;
}

// The `data:` lines of an event stream, parsed.
export function eventsIn(stream: string): MiraEvent[] {
	return [...stream.matchAll(/^data: (.+)$/gm)].map(([, json]) => JSON.parse(json ?? ""));
}
