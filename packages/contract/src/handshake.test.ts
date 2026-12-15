import { describe, expect, it } from "vite-plus/test";
import { formatHandshake, parseHandshake } from "./handshake.ts";

const handshake = { port: 51_234, token: "t".repeat(43) };

describe("handshake", () => {
	it("reads back the line the core prints", () => {
		const line = formatHandshake(handshake);

		expect(parseHandshake(line)).toEqual(handshake);
	});

	it("ignores other stdout lines", () => {
		expect(parseHandshake("bun: compiling")).toBeUndefined();
	});

	it("rejects a handshake with a short token", () => {
		const line = formatHandshake({ port: 1, token: "short" });

		expect(() => parseHandshake(line)).toThrow();
	});
});
