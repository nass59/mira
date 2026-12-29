import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vite-plus/test";
import { openFactoryLogs } from "./factory-logs.ts";
import { openGitHub } from "./github.ts";

const none = { nodes: [] };

it("announces GitHub's first answer right away, not at the next poll", async () => {
	const now = new Date().toISOString();
	const owned = { nodes: [{ nameWithOwner: "acme/shop", createdAt: now, pushedAt: now }] };
	const viewer = { login: "acme", repositories: owned, pullRequests: none };
	const repository = { open: none, closed: none, pullRequests: none };
	const github = openGitHub({
		askYours: async () => JSON.stringify({ data: { viewer } }),
		ask: async () => JSON.stringify({ data: { repository } }),
	});
	const home = mkdtempSync(join(tmpdir(), "mira-factory-"));
	const logs = openFactoryLogs({ home, github, pollMs: 60_000 });
	const seen: (string | null)[] = [];

	const stop = logs.watch(() => seen.push(logs.snapshot().github.answeredAt));

	await vi.waitFor(() => expect(seen.at(-1)).toEqual(expect.any(String)));
	stop();
});
