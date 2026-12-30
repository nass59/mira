import { randomBytes } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { formatHandshake } from "@mira/contract/handshake";
import { openAnswers } from "./answers.ts";
import { openChanges } from "./changes.ts";
import { openCloses } from "./closes.ts";
import { openFactoryLogs } from "./factory-logs.ts";
import {
	callGitHub,
	openAbout,
	openChecks,
	openDescription,
	openFile,
	openGitHub,
	openPreviews,
	openReviews,
} from "./github.ts";
import { openIcons } from "./icons.ts";
import { openMerges } from "./merges.ts";
import { openQueues } from "./queues.ts";
import { openRevisions } from "./revisions.ts";
import { createHandler } from "./server.ts";

// The packaged app's WebView, and the Vite dev server that `tauri dev` loads.
const ALLOWED_ORIGINS = new Set(["tauri://localhost", "http://localhost:1420"]);

// The factory reads the same variable.
const FACTORY_HOME = process.env["FACTORY_HOME"] ?? join(homedir(), ".factory");

const token = randomBytes(32).toString("base64url");
const github = openGitHub();
const logs = openFactoryLogs({ home: FACTORY_HOME, github });
// Three calls in a row must end before the server's 30 seconds without a byte.
const act = (args: string[]) => callGitHub(args, 9_000);
const handler = createHandler({
	token,
	allowedOrigins: ALLOWED_ORIGINS,
	logs,
	about: openAbout(callGitHub),
	icon: openIcons(callGitHub),
	changes: openChanges((path) => callGitHub([path])),
	previews: openPreviews(),
	checks: openChecks(callGitHub),
	reviews: openReviews(callGitHub),
	description: openDescription(callGitHub),
	file: openFile(callGitHub),
	answer: openAnswers({ call: act, onSent: github.refresh }),
	revise: openRevisions(act),
	merges: openMerges({ call: act, onMerged: github.refresh }),
	close: openCloses({ call: act, onClosed: github.refresh }),
	queue: openQueues({ call: act, snapshot: logs.snapshot, onQueued: github.refresh }),
});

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
