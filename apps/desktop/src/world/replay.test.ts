import { describe, expect, it } from "vite-plus/test";
import { at, aTry, step } from "../test-tries.ts";
import { lanesOf } from "./memory.tsx";
import { nextMoment, type Span, spansOf } from "./replay.ts";

const NOW = Date.parse(at(30));
const DAY = 24 * 60;

describe("the replay", () => {
	const span = (from: number, to: number, more: Partial<Span> = {}): Span => ({
		id: `${from}`,
		project: "acme/shop",
		start: Date.parse(at(from)),
		end: Date.parse(at(to)),
		mergedAt: null,
		...more,
	});

	it("takes when each try ran: until now, its end, or its last sign of life", () => {
		const steps = [step("implement", 1, { lastAction: { at: at(9), tool: "Write", summary: "" } })];
		const tries = [
			aTry({ id: "running" }),
			aTry({ id: "ended", state: "done", endedAt: at(12) }),
			aTry({ id: "interrupted", state: "interrupted", steps }),
			aTry({ id: "old", startedAt: at(-3 * DAY), endedAt: at(-2 * DAY), state: "done" }),
		];

		expect(spansOf(tries, NOW).map(({ id, end }) => [id, new Date(end).toISOString()])).toEqual([
			["running", at(30)],
			["ended", at(12)],
			["interrupted", at(9)],
		]);
	});

	it("skips the time without work, up to just before the next try", () => {
		const spans = [span(0, 5), span(25, 28)];

		expect(nextMoment(spans, Date.parse(at(6)), NOW)).toBe(Date.parse(at(25)) - 20_000);
	});

	it("reaches now in about 40 seconds, whatever ran", () => {
		const spans = [span(0, 12, { mergedAt: Date.parse(at(20)) }), span(3, 28)];
		let moment = Date.parse(at(0));
		let ticks = 0;

		while (moment < NOW && ticks < 1_000) {
			moment = nextMoment(spans, moment, NOW);
			ticks += 1;
		}

		expect(ticks).toBeGreaterThan(200);
		expect(ticks).toBeLessThan(500);
	});

	it("puts tries that ran together above each other", () => {
		expect(lanesOf([span(0, 9), span(5, 12), span(10, 15)]).map(({ lane }) => lane)).toEqual([
			0, 1, 0,
		]);
	});
});
