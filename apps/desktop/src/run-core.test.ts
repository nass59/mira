import { describe, expect, it } from "vite-plus/test";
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

	const launch: Launch = async (_onLine, onEnd) => {
		ends.push(onEnd);

		if (!launches) {
			throw new Error("not found");
		}

		return { kill: async () => void (kills += 1) };
	};

	const stop = runCore(nothing, (status) => statuses.push(status), nothing, launch);

	return {
		statuses,
		stop,
		starts: () => ends.length,
		kills: () => kills,
		end: () => ends.at(-1)?.(),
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
