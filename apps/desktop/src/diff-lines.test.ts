import { describe, expect, it } from "vite-plus/test";
import { gapsOf, hiddenIn, hunksOf } from "./diff-lines.ts";

const TWO = "@@ -5,4 +5,5 @@\n a\n-b\n+c\n+d\n e\n f\n@@ -20,3 +21,4 @@\n+g\n h\n i\n j";

describe("the lines a diff leaves out", () => {
	it("are before, between and after its parts, in the numbers of the new file", () => {
		expect(gapsOf(hunksOf(TWO))).toEqual([
			{ first: 1, last: 4 },
			{ first: 10, last: 20 },
			{ first: 25, last: null },
		]);
		expect(gapsOf(hunksOf(TWO), 90).at(-1)).toEqual({ first: 25, last: 90 });
	});

	it.each([
		["its last line changed", "@@ -1,2 +1,2 @@\n a\n-b\n+c", 3],
		["it is short", "@@ -1,2 +1,3 @@\n+a\n b\n c", 4],
		["git says so", "@@ -1,3 +1,4 @@\n+a\n b\n c\n d\n\\ No newline at end of file", 5],
		["it is new", "@@ -0,0 +1,2 @@\n+a\n+b", 3],
		["it is now empty", "@@ -1,2 +0,0 @@\n-a\n-b", 1],
	])("are none when the diff shows the whole file, as %s", (_, diff, next) => {
		expect(gapsOf(hunksOf(diff))).toEqual([
			{ first: 1, last: 0 },
			{ first: next, last: next - 1 },
		]);
	});

	it("are hidden until each end reaches the other", () => {
		const gap = { first: 10, last: 20 };

		expect(hiddenIn(gap, { start: 3, end: 2 })).toEqual({ first: 13, last: 18 });
		expect(hiddenIn(gap, { start: 5, end: 6 })).toBeUndefined();
		expect(hiddenIn(gap, { start: 20, end: 20 })).toBeUndefined();
	});
});
