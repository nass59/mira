import { describe, expect, it } from "vite-plus/test";
import { projectColours } from "./colours.ts";

describe("the colours of projects", () => {
	it("stay as projects arrive, and turn grey beyond four", () => {
		expect([...projectColours(["d", "a", "c", "b", "e"])]).toEqual([
			["d", "project-1"],
			["a", "project-2"],
			["c", "project-3"],
			["b", "project-4"],
			["e", "project-other"],
		]);
	});
});
