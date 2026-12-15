import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { type Handshake, parseHandshake } from "@mira/contract/handshake";
import { afterEach, describe, expect, it } from "vite-plus/test";

const running: ChildProcess[] = [];

afterEach(() => {
	for (const child of running.splice(0)) {
		child.kill();
	}
});

// The real core under Bun, with `bun:sqlite`: the other tests run Node's driver (ADR-0010).
async function launch(dataDir: string) {
	const child = spawn("bun", ["run", join(import.meta.dirname, "main.ts")], {
		env: { ...process.env, MIRA_DATA_DIR: dataDir },
		stdio: ["ignore", "pipe", "inherit"],
	});

	running.push(child);

	let handshake: Handshake | undefined;

	for await (const line of createInterface({ input: child.stdout })) {
		handshake = parseHandshake(line);

		if (handshake !== undefined) {
			break;
		}
	}

	if (handshake === undefined) {
		throw new Error("The core exited without a handshake");
	}

	const { port, token } = handshake;

	return async (method: string, path: string, body?: unknown) => {
		const response = await fetch(`http://127.0.0.1:${port}${path}`, {
			method,
			headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
			body: body === undefined ? undefined : JSON.stringify(body),
		});

		return { status: response.status, body: await response.json() };
	};
}

describe("core under Bun", () => {
	it("adds a project, records a feature and shows both after a restart", async () => {
		const dataDir = mkdtempSync(join(tmpdir(), "mira-data-"));
		const repo = join(mkdtempSync(join(tmpdir(), "mira-repo-")), "demo-site");

		execFileSync("git", ["init", "--quiet", repo]);

		const first = await launch(dataDir);
		const added = await first("POST", "/projects", { repoPath: repo });
		const feature = { title: "Contact form", description: "Send a message" };

		expect(added).toMatchObject({ status: 201, body: { id: "demo-site" } });
		expect(await first("POST", "/projects", { repoPath: repo })).toEqual(added);
		expect(await first("POST", "/projects/demo-site/features", feature)).toMatchObject({
			status: 201,
			body: { seq: 2, type: "feature.requested" },
		});

		for (const child of running.splice(0)) {
			child.kill();
		}

		const second = await launch(dataDir);

		expect((await second("GET", "/projects")).body).toEqual([added.body]);
		expect((await second("GET", "/projects/demo-site/features")).body).toMatchObject([feature]);
	}, 15_000);
});
