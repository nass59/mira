import { formatHandshake } from "@mira/contract/handshake";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { CoreStatus } from "./core-connection.ts";
import type { Launch } from "./launch-core.ts";
import { runCore } from "./run-core.ts";

const nothing = () => {};

const settled = () => new Promise((resolve) => setTimeout(resolve));

// A core that never says it is ready, and ends when told to.
function run({ launches = true } = {}) {
	const statuses: CoreStatus[] = [];
	const ends: (() => void)[] = [];
	let kills = 0;
	let time = 0;

	const launch: Launch = async (_onLine, onEnd) => {
		ends.push(onEnd);

		if (!launches) {
			throw new Error("not found");
		}

		return { kill: async () => void (kills += 1) };
	};

	const stop = runCore(
		nothing,
		(status) => statuses.push(status),
		nothing,
		launch,
		() => time,
	);

	return {
		statuses,
		stop,
		starts: () => ends.length,
		kills: () => kills,
		end: () => ends.at(-1)?.(),
		wait: (minutes: number) => void (time += minutes * 60_000),
	};
}

describe("runCore", () => {
	it("starts a core that stopped three times, then says it stopped for good", () => {
		const { statuses, starts, end } = run();

		for (let times = 0; times < 4; times += 1) {
			end();
		}

		expect(starts()).toBe(4);
		expect(statuses).toEqual(["disconnected", "disconnected", "disconnected", "stopped"]);
	});

	it("starts it again each time when the stops are spread over hours", () => {
		const { statuses, starts, end, wait } = run();

		for (let times = 0; times < 10; times += 1) {
			end();
			wait(20);
		}

		expect(starts()).toBe(11);
		expect(statuses).not.toContain("stopped");
	});

	it("gives up on a fourth stop within the hour, even after a quiet day", () => {
		const { statuses, starts, end, wait } = run();

		end();
		wait(24 * 60);

		for (let times = 0; times < 4; times += 1) {
			end();
			wait(19);
		}

		expect(starts()).toBe(5);
		expect(statuses.at(-1)).toBe("stopped");
	});

	it("gives up the same way on a core that can't start", async () => {
		const { statuses, starts } = run({ launches: false });

		await settled();

		expect(starts()).toBe(4);
		expect(statuses.at(-1)).toBe("stopped");
	});

	it("does not start it again once Mira stops it", async () => {
		const { stop, starts, kills, end } = run();

		await settled();
		stop();
		end();

		expect(starts()).toBe(1);
		expect(kills()).toBe(1);
	});
});

describe("the snapshots of a core", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	const empty = {
		tries: [],
		queue: [],
		outside: [],
		projects: [],
		unread: [],
		github: {
			answeredAt: null,
			silentSince: "2026-01-15T10:00:00.000Z",
			unanswered: [],
			problem: null,
		},
		factoryOn: true,
		backlogs: [],
		problems: [],
	};

	it("says the core answers again after one that failed, though the stream never broke", async () => {
		const stream = new EventTarget();
		const statuses: CoreStatus[] = [];
		const answers = [new Response("", { status: 500 }), Response.json(empty)];

		vi.stubGlobal("EventSource", function () {
			return Object.assign(stream, { close: nothing });
		});
		vi.stubGlobal("fetch", async () => answers.shift());

		const launch: Launch = async (onLine) => {
			onLine(formatHandshake({ port: 1, token: "a".repeat(32) }));

			return { kill: async () => {} };
		};

		const stop = runCore(nothing, (status) => statuses.push(status), nothing, launch);

		stream.dispatchEvent(new Event("ready"));
		await vi.waitFor(() => expect(statuses.at(-1)).toBe("disconnected"));
		stream.dispatchEvent(new Event("changed"));
		await vi.waitFor(() => expect(statuses.at(-1)).toBe("connected"));
		stop();

		expect(statuses).toEqual(["connected", "disconnected", "connected"]);
	});
});
