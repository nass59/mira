import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Snapshot, TryDetail } from "@mira/contract/api";
import {
	type FactoryEvent,
	factoryEventSchema,
	knownTypes,
	type Log,
} from "@mira/contract/factory-log";
import { backlogsOf } from "@mira/core/backlog";
import { branchesToAsk, withDecisions } from "@mira/core/decisions";
import { detailFrom } from "@mira/core/detail";
import { recentLogs } from "@mira/core/moment";
import { outsideOf } from "@mira/core/outside";
import { withGitHub } from "@mira/core/queue";
import { triesFrom } from "@mira/core/tries";
import type { GitHub } from "./github.ts";

export type FactoryLogs = {
	snapshot(): Snapshot;
	// Undefined for a try that has no log.
	detail(id: string): TryDetail | undefined;
	// The logs of the last 24 hours, whole, with the decisions only GitHub knows.
	recent(): Log[];
	// Calls `listener` after the snapshot changes, until the returned function is called.
	watch(listener: () => void): () => void;
};

type Options = {
	// `~/.factory` in the app. Mira only ever reads it.
	home: string;
	github: GitHub;
	pollMs?: number;
	isAlive?: (pid: number) => boolean;
};

type Parsed = { events: FactoryEvent[]; problem?: string };

export function openFactoryLogs({
	home,
	github,
	pollMs = 1_000,
	isAlive = processIsAlive,
}: Options): FactoryLogs {
	const dir = join(home, "deliveries");
	const pidsDir = join(home, "pids");
	const cache = new Map<string, Parsed & { size: number }>();
	const listeners = new Set<() => void>();
	let timer: NodeJS.Timeout | undefined;
	let seen = "";

	// Logs only grow, so an unchanged size means an unchanged log.
	function read(id: string): Parsed {
		const file = join(dir, id, "events.jsonl");

		try {
			const { size } = statSync(file);
			const cached = cache.get(id);

			if (cached?.size === size) {
				return cached;
			}

			const parsed = { ...parseLog(id, readFileSync(file, "utf8")), size };

			cache.set(id, parsed);

			return parsed;
		} catch (error) {
			// The factory makes the folder just before the first event.
			if (isMissing(error)) {
				return { events: [] };
			}

			return { events: [], problem: `The log of try ${id} can't be opened` };
		}
	}

	// ponytail: every try ever run, about 1 kB each. Send only recent ones once there are thousands.
	function snapshot(): Snapshot {
		const { ids, problem } = listLogs(dir);
		const logs = ids.map((id) => ({ id, ...read(id) }));
		const { projects, repositories, pullRequests, status } = github.read(branchesToAsk(logs));
		const tries = triesFrom(withDecisions(logs, repositories), isAlive);

		return {
			...withGitHub(tries, repositories, pullRequests),
			backlogs: backlogsOf(tries, repositories, pullRequests),
			outside: outsideOf(pullRequests, projects, logs),
			projects,
			unread: projects.filter((project) => !repositories.has(project)),
			github: status,
			factoryOn: factoryIsOn(),
			problems: [problem, ...logs.map((log) => log.problem)].filter((text) => text !== undefined),
		};
	}

	// Each factory process leaves an empty file named after its pid, which stays behind after a crash.
	// ponytail: the pid of a crashed one may be reused by another program, as in `factory stop`. Compare start times
	// if that bites.
	function factoryIsOn(): boolean {
		try {
			return readdirSync(pidsDir).some((name) => /^\d+$/.test(name) && isAlive(Number(name)));
		} catch (error) {
			// No factory has run yet.
			if (isMissing(error)) {
				return false;
			}

			throw error;
		}
	}

	function detail(id: string): TryDetail | undefined {
		// The id comes from a URL, so only a listed one becomes a path.
		return listLogs(dir).ids.includes(id) ? detailFrom(read(id).events) : undefined;
	}

	function recent(): Log[] {
		const logs = listLogs(dir).ids.map((id) => ({ id, events: read(id).events }));

		const { repositories } = github.read(branchesToAsk(logs));

		return recentLogs(withDecisions(logs, repositories), Date.now());
	}

	// Compares the result, not the files: a factory process that dies, or an answer from GitHub, touches no log.
	// O(n) in logs for one stat each, and only the log being written is read again.
	function poll(): void {
		const now = JSON.stringify(snapshot());

		if (now === seen) {
			return;
		}

		seen = now;

		for (const listener of listeners) {
			listener();
		}
	}

	function watch(listener: () => void): () => void {
		listeners.add(listener);

		if (timer === undefined) {
			seen = JSON.stringify(snapshot());
			timer = setInterval(poll, pollMs);
		}

		return () => {
			listeners.delete(listener);

			if (listeners.size === 0) {
				clearInterval(timer);
				timer = undefined;
			}
		};
	}

	// The next poll could be a second away, and the first answer is what Mira waits for to open.
	github.onAnswer(() => {
		if (timer !== undefined) {
			poll();
		}
	});

	return { snapshot, detail, recent, watch };
}

// Try ids are UUIDv7s, so sorting them by name sorts them by time.
function listLogs(dir: string): { ids: string[]; problem?: string } {
	try {
		const entries = readdirSync(dir, { withFileTypes: true });

		return {
			ids: entries
				.filter((entry) => entry.isDirectory())
				.map((entry) => entry.name)
				.sort(),
		};
	} catch (error) {
		// No Delivery has run yet.
		return isMissing(error) ? { ids: [] } : { ids: [], problem: `${dir} can't be opened` };
	}
}

function parseLog(id: string, text: string): Parsed {
	// Complete lines only: the factory may be writing the last one right now.
	const lines = text
		.slice(0, text.lastIndexOf("\n") + 1)
		.split("\n")
		.filter(Boolean);
	const events: FactoryEvent[] = [];
	let unread = 0;

	for (const line of lines) {
		const event = parseLine(line);

		if (event === "unreadable") {
			unread += 1;
		} else if (event !== "unknown") {
			events.push(event);
		}
	}

	if (unread === 0) {
		return { events };
	}

	return {
		events,
		problem: `The log of try ${id} has ${unread} ${unread === 1 ? "line" : "lines"} Mira can't read`,
	};
}

function parseLine(line: string): FactoryEvent | "unknown" | "unreadable" {
	let json: unknown;

	try {
		json = JSON.parse(line);
	} catch {
		return "unreadable";
	}

	const type = typeof json === "object" && json !== null && "type" in json ? json.type : undefined;

	if (typeof type === "string" && !knownTypes.has(type)) {
		return "unknown";
	}

	const parsed = factoryEventSchema.safeParse(json);

	return parsed.success ? parsed.data : "unreadable";
}

const codeOf = (error: unknown) =>
	error instanceof Error && "code" in error ? error.code : undefined;

const isMissing = (error: unknown) => codeOf(error) === "ENOENT";

function processIsAlive(pid: number): boolean {
	// 0 is no process: a log without a pid. Sent to `kill`, it would mean our own group.
	if (pid === 0) {
		return false;
	}

	try {
		return process.kill(pid, 0);
	} catch (error) {
		// EPERM: it lives, under another user.
		return codeOf(error) === "EPERM";
	}
}
