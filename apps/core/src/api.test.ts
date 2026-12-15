import { existsSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { MiraEvent } from "@mira/contract/events";
import { describe, expect, it } from "vite-plus/test";
import { PORT, call, eventsIn, newRepo, readUntil, request, startCore } from "./test-core.ts";

const FEATURE = { title: "Add a contact form", description: "Visitors can send a message." };

async function coreWithProject() {
	const core = startCore();
	const repo = newRepo();
	const { body: project } = await call(core.handler, "POST", "/projects", { repoPath: repo });

	return { ...core, repo, project };
}

// Opens a project's event stream and reads until `count` events have arrived.
async function streamEvents(
	core: ReturnType<typeof startCore>,
	projectId: string,
	count: number,
	headers: Record<string, string> = {},
	whileOpen: () => Promise<unknown> = async () => {},
): Promise<MiraEvent[]> {
	const response = await core.handler(request(`/projects/${projectId}/events`, headers), PORT);
	const reader = response.body?.getReader();
	const reading = readUntil(reader, (received) => eventsIn(received).length >= count);

	await whileOpen();

	return eventsIn(await reading);
}

describe("add a project", () => {
	it("writes .mira/project.yaml in the repo and the event log outside it", async () => {
		const { dataDir, handler, repo, project } = await coreWithProject();

		expect(project).toEqual({
			id: "photo-portfolio",
			name: "photo-portfolio",
			repoPath: realpathSync(repo),
		});
		expect(readFileSync(join(repo, ".mira", "project.yaml"), "utf8")).toBe(
			"id: photo-portfolio\nname: photo-portfolio\nteam: feature-team-mvp\n",
		);
		expect(existsSync(join(dataDir, "projects", "photo-portfolio", "events.sqlite"))).toBe(true);
		expect(existsSync(join(repo, ".mira", "events.sqlite"))).toBe(false);
		expect((await call(handler, "GET", "/projects")).body).toEqual([project]);
	});

	it("records the binding as the project's first event", async () => {
		const core = await coreWithProject();
		const [added] = await streamEvents(core, core.project.id, 1, { "last-event-id": "0" });

		expect(added).toMatchObject({
			seq: 1,
			type: "project.added",
			actor: { kind: "user" },
			causationId: null,
			payload: { name: "photo-portfolio", repoPath: realpathSync(core.repo) },
		});
	});

	it("returns the same project when the repo is added twice", async () => {
		const { handler, repo, project } = await coreWithProject();
		const again = await call(handler, "POST", "/projects", { repoPath: repo });

		expect(again.body).toEqual(project);
		expect((await call(handler, "GET", "/projects")).body).toHaveLength(1);
	});

	it("gives a second repo with the same folder name its own id", async () => {
		const { handler } = await coreWithProject();
		const second = await call(handler, "POST", "/projects", { repoPath: newRepo() });

		expect(second.body.id).toBe("photo-portfolio-2");
	});

	it("keeps the id of an existing project file", async () => {
		const first = await coreWithProject();
		// The same repo on a fresh install: its project.yaml is already committed.
		const fresh = startCore();
		const added = await call(fresh.handler, "POST", "/projects", { repoPath: first.repo });

		expect(added.body.id).toBe("photo-portfolio");
	});

	it("refuses a folder that is not a git repository", async () => {
		const { handler } = startCore();
		const added = await call(handler, "POST", "/projects", { repoPath: "/" });

		expect(added.status).toBe(400);
		expect(added.body.error).toMatch(/not a git repository/);
	});
});

describe("request a feature", () => {
	it("appends feature.requested with seq, causation and actor, and lists the feature", async () => {
		const core = await coreWithProject();
		const created = await call(
			core.handler,
			"POST",
			`/projects/${core.project.id}/features`,
			FEATURE,
		);

		expect(created.status).toBe(201);
		expect(created.body).toMatchObject({
			seq: 2,
			type: "feature.requested",
			version: 1,
			actor: { kind: "user" },
			causationId: null,
			payload: FEATURE,
		});

		const { body: features } = await call(
			core.handler,
			"GET",
			`/projects/${core.project.id}/features`,
		);

		expect(features).toEqual([
			{
				id: created.body.featureId,
				...FEATURE,
				state: "requested",
				requestedAt: created.body.occurredAt,
			},
		]);
	});

	it("streams the new event to a connected UI", async () => {
		const core = await coreWithProject();
		const path = `/projects/${core.project.id}/features`;
		const events = await streamEvents(core, core.project.id, 1, {}, () =>
			call(core.handler, "POST", path, FEATURE),
		);

		expect(events.map((event) => event.type)).toEqual(["feature.requested"]);
	});

	it("refuses a feature without a title", async () => {
		const core = await coreWithProject();
		const created = await call(core.handler, "POST", `/projects/${core.project.id}/features`, {
			title: "  ",
			description: "",
		});

		expect(created.status).toBe(400);
		expect(created.body.error).toMatch(/^title:/);
	});

	it("answers 404 for an unknown project", async () => {
		const { handler } = startCore();

		expect((await call(handler, "GET", "/projects/nope/features")).status).toBe(404);
	});
});

describe("restart", () => {
	it("shows the same projects and features, rebuilt from the log", async () => {
		const core = await coreWithProject();

		await call(core.handler, "POST", `/projects/${core.project.id}/features`, FEATURE);
		// Wipe the projection: only the events may bring the feature back.
		new DatabaseSync(join(core.dataDir, "projects", core.project.id, "events.sqlite")).exec(
			"DELETE FROM features",
		);

		const restarted = startCore(core.dataDir);

		expect((await call(restarted.handler, "GET", "/projects")).body).toEqual([core.project]);
		expect(
			(await call(restarted.handler, "GET", `/projects/${core.project.id}/features`)).body,
		).toMatchObject([FEATURE]);
	});
});

describe("event stream resume", () => {
	it("delivers the events missed since Last-Event-ID, then live ones, with no gap or duplicate", async () => {
		const core = await coreWithProject();
		const path = `/projects/${core.project.id}/features`;

		// The UI saw seq 1 and 2, then lost its connection while two more features arrived.
		await call(core.handler, "POST", path, FEATURE);
		await call(core.handler, "POST", path, { ...FEATURE, title: "Missed one" });
		await call(core.handler, "POST", path, { ...FEATURE, title: "Missed two" });

		const events = await streamEvents(core, core.project.id, 3, { "last-event-id": "2" }, () =>
			call(core.handler, "POST", path, { ...FEATURE, title: "Live" }),
		);

		expect(events.map((event) => event.seq)).toEqual([3, 4, 5]);
		expect(
			events.map((event) => event.type === "feature.requested" && event.payload.title),
		).toEqual(["Missed one", "Missed two", "Live"]);
	});

	it("refuses a Last-Event-ID that is not a seq", async () => {
		const core = await coreWithProject();
		const response = await core.handler(
			request(`/projects/${core.project.id}/events`, { "last-event-id": "abc" }),
			PORT,
		);

		expect(response.status).toBe(400);
	});
});
