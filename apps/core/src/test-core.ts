import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Snapshot, snapshotSchema } from "@mira/contract/api";
import { openAnswers } from "./answers.ts";
import { openChanges } from "./changes.ts";
import { openCloses } from "./closes.ts";
import { openFactoryLogs } from "./factory-logs.ts";
import {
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

export const PORT = 51_234;
export const TOKEN = "a".repeat(43);
export const ORIGIN = "tauri://localhost";

export const PID = 4_242;

// GitHub's answer for a project without issues or pull requests.
const nothing = async () => {
	const none = { nodes: [] };

	return JSON.stringify({
		data: { repository: { open: none, closed: none, pullRequests: none } },
	});
};

// GitHub's answer for someone without a project or a pull request.
const nothingYours = async () => {
	const none = { nodes: [] };

	return JSON.stringify({
		data: { viewer: { login: "acme", repositories: none, pullRequests: none } },
	});
};

// The core over a fresh factory home. `alive` holds the factory processes that run. `ask`, `askYours`, `call`,
// `askPreviews` and `act` answer as GitHub.
export function startCore(
	ask: (project: string, branches: string[]) => Promise<string> = nothing,
	askYours: () => Promise<string> = nothingYours,
	call: (path: string) => Promise<string> = nothing,
	askPreviews: (project: string, pullRequest: number) => Promise<string> = nothing,
	act: (args: string[]) => Promise<string> = nothing,
) {
	const home = mkdtempSync(join(tmpdir(), "mira-factory-"));
	const alive = new Set([PID]);
	const github = openGitHub({ ask, askYours, maxAgeMs: 10 });
	const logs = openFactoryLogs({ home, github, pollMs: 10, isAlive: (pid) => alive.has(pid) });
	const handler = createHandler({
		token: TOKEN,
		allowedOrigins: new Set([ORIGIN]),
		logs,
		about: openAbout(act),
		icon: openIcons(act),
		changes: openChanges(call),
		previews: openPreviews(askPreviews),
		checks: openChecks(act),
		reviews: openReviews(act),
		description: openDescription(act),
		file: openFile(act),
		answer: openAnswers({ call: act, onSent: github.refresh }),
		revise: openRevisions(act),
		merges: openMerges({ call: act, onMerged: github.refresh }),
		close: openCloses({ call: act, onClosed: github.refresh }),
		queue: openQueues({ call: act, snapshot: logs.snapshot, onQueued: github.refresh }),
	});

	async function snapshot(): Promise<Snapshot> {
		const response = await handler(request("/tries"), PORT);

		return snapshotSchema.parse(await response.json());
	}

	return {
		home,
		alive,
		handler,
		snapshot,
		// Marks a factory process the way the factory does.
		mark(pid: number) {
			mkdirSync(join(home, "pids"), { recursive: true });
			writeFileSync(join(home, "pids", String(pid)), "");
		},
		write: (id: string, ...lines: (object | string)[]) => writeLog(home, id, lines),
	};
}

// Appends lines to a try's log the way the factory does.
export function writeLog(home: string, id: string, lines: (object | string)[]): void {
	const dir = join(home, "deliveries", id);
	const texts = lines.map((line) => (typeof line === "string" ? line : JSON.stringify(line)));

	mkdirSync(dir, { recursive: true });
	appendFileSync(join(dir, "events.jsonl"), texts.map((text) => `${text}\n`).join(""));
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
