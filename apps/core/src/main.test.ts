import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { snapshotSchema } from "@mira/contract/api";
import { type Handshake, parseHandshake } from "@mira/contract/handshake";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { writeLog } from "./test-core.ts";

const running: ChildProcess[] = [];

afterEach(() => {
	for (const child of running.splice(0)) {
		child.kill();
	}
});

async function launch(home: string): Promise<Handshake> {
	const child = spawn("bun", ["run", join(import.meta.dirname, "main.ts")], {
		// A name that never resolves, so gh reaches no one.
		env: { ...process.env, FACTORY_HOME: home, GH_HOST: "github.invalid" },
		stdio: ["ignore", "pipe", "inherit"],
	});

	running.push(child);

	for await (const line of createInterface({ input: child.stdout })) {
		const handshake = parseHandshake(line);

		if (handshake !== undefined) {
			return handshake;
		}
	}

	throw new Error("The core exited without a handshake");
}

// The other tests run under Node, with a fake for whether a process lives.
describe("core under Bun", () => {
	it("serves the tasks of FACTORY_HOME, and knows which factory process still runs", async () => {
		const home = mkdtempSync(join(tmpdir(), "mira-factory-"));
		const started = {
			ts: "2026-01-15T10:00:00.000Z",
			type: "delivery.started",
			project: "acme/shop",
			ticket: "7",
		};

		writeLog(home, "task-a", [{ ...started, branch: "factory/7-a", pid: process.pid }]);
		writeLog(home, "task-b", [{ ...started, branch: "factory/7-b", pid: 2 ** 30 }]);
		writeLog(home, "task-c", [{ ...started, branch: "factory/7-c" }]);

		const { port, token } = await launch(home);
		const response = await fetch(`http://127.0.0.1:${port}/tasks`, {
			headers: { authorization: `Bearer ${token}` },
		});
		const { tasks } = snapshotSchema.parse(await response.json());

		expect(tasks.map((task) => task.state)).toEqual(["working", "interrupted", "interrupted"]);
	}, 15_000);
});
