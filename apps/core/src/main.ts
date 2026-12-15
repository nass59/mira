import { Database } from "bun:sqlite";
import { randomBytes } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { formatHandshake } from "@mira/contract/handshake";
import { openProjects } from "@mira/core/projects";
import { createHandler } from "./server.ts";

// The packaged app's WebView, and the Vite dev server that `tauri dev` loads.
const ALLOWED_ORIGINS = new Set(["tauri://localhost", "http://localhost:1420"]);

// ADR-0010: outside every repo, so `git clean` can't delete it. The override is for smoke tests.
const DATA_DIR =
	process.env["MIRA_DATA_DIR"] ?? join(homedir(), "Library", "Application Support", "Mira");

const token = randomBytes(32).toString("base64url");
const projects = openProjects({ dataDir: DATA_DIR, openDb: (path) => new Database(path) });
const handler = createHandler({ token, allowedOrigins: ALLOWED_ORIGINS, projects });

const server = Bun.serve({
	hostname: "127.0.0.1",
	port: 0,
	// Above the SSE heartbeat, so Bun never closes a live stream as idle.
	idleTimeout: 30,
	fetch: (request, bunServer) => handler(request, bunServer.port ?? 0),
});

console.log(formatHandshake({ port: server.port ?? 0, token }));

// The shell holds our stdin: when it closes, the app is gone and the core must not linger.
if (process.argv.includes("--exit-with-stdin")) {
	process.stdin.on("end", () => process.exit(0));
	process.stdin.resume();
}
