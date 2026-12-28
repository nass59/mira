import { totalCost } from "@mira/core/costs";
import { describe, expect, it } from "vite-plus/test";
import { costDays, recentOf, ticksOf } from "./cost-days.ts";
import { at, aTry, passed, step } from "./test-tries.ts";

const DAY = 24 * 60;
const now = Date.parse(at(30));

describe("the cost of the last days", () => {
	it("has 14 days that end today, the empty ones included", () => {
		const days = costDays([aTry({ steps: [passed("implement", 0, 5, 2, "end")] })], now);

		expect(days).toHaveLength(14);
		expect(days.at(0)?.total).toEqual({ usd: 0, unknown: 0 });
		expect(days.at(-1)?.total).toEqual({ usd: 2, unknown: 0 });
	});

	it("divides a day by project, and leaves out what is older", () => {
		const tries = [
			aTry({ steps: [passed("implement", -14 * DAY, -14 * DAY + 5, 9, "end")] }),
			aTry({ steps: [passed("implement", 0, 5, 2, "end")] }),
			aTry({ project: "acme/notes", steps: [passed("implement", 0, 5, 3, "end")] }),
		];

		expect(costDays(tries, now).at(-1)?.parts).toEqual([
			{ key: "acme/shop", usd: 2, unknown: 0 },
			{ key: "acme/notes", usd: 3, unknown: 0 },
		]);
		expect(totalCost(recentOf(tries, now)).usd).toBe(5);
	});

	it("keeps the projects in the same order every day", () => {
		const shop = (from: number) => passed("implement", from, from + 1, 1, "end");
		const tries = [
			aTry({ steps: [shop(-DAY)] }),
			aTry({ project: "acme/notes", steps: [shop(-DAY), shop(0)] }),
			aTry({ steps: [shop(5)] }),
		];

		for (const { parts } of costDays(tries, now).slice(-2)) {
			expect(parts.map(({ key }) => key)).toEqual(["acme/shop", "acme/notes"]);
		}
	});

	it("keeps a cost that was never logged on its day, though the try still runs today", () => {
		const unlogged = step("triage", -DAY, { endedAt: at(-DAY + 1), next: "implement" });
		const days = costDays([aTry({ steps: [unlogged, step("implement", 0)] })], now);

		expect(days.at(-2)?.total.unknown).toBe(1);
		expect(days.at(-1)?.total.unknown).toBe(0);
	});
});

describe("the chart's lines", () => {
	it.each([
		{ most: 0, ticks: [0, 1] },
		{ most: 3.2, ticks: [0, 1, 2, 3, 4] },
		{ most: 16.11, ticks: [0, 5, 10, 15, 20] },
		{ most: 40, ticks: [0, 10, 20, 30, 40] },
		{ most: 230, ticks: [0, 100, 200, 300] },
	])("are round and cover a day of $most dollars", ({ most, ticks }) => {
		expect(ticksOf(most)).toEqual(ticks);
	});
});
