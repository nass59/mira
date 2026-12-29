import { describe, expect, it } from "vite-plus/test";
import { colouredLines } from "./code-colours.ts";
import { hunksOf } from "./diff-lines.ts";

const coloured = (path: string, diff: string) =>
	colouredLines(hunksOf(`@@ -1 +1 @@\n${diff}`)[0]?.lines ?? [], path);

// What has a colour, line by line.
const looks = (path: string, diff: string) =>
	coloured(path, diff).map((line) =>
		line.flatMap(({ text, look }) =>
			look === null ? [] : [`${text}: ${look.replace("text-", "")}`],
		),
	);

describe("the colours of code", () => {
	it.each([
		["src/a.ts", "+return 'a'", ["return: code-word", "'a': code-string"]],
		["a/b.PY", "+return 1", ["return: code-word", "1: code-number"]],
		["a.json", '+"a": 1', ['"a": code-name', "1: code-number"]],
		["Makefile", "+# a", ["# a: soft"]],
	])("follow the language of %s", (path, diff, expected) => {
		expect(looks(path, diff)).toEqual([expected]);
	});

	it.each(["a.unknown", "LICENSE", ".gitignore"])("leave %s plain", (path) => {
		expect(coloured(path, "+return 'a'")).toEqual([[{ text: "return 'a'", look: null }]]);
	});

	it("go on over the lines of one comment", () => {
		expect(looks("a.ts", " /* a\n+b\n */")).toEqual([["/* a: soft"], ["b: soft"], ["*/: soft"]]);
	});

	it("read the old code and the new code apart", () => {
		// Read together, the comment that was removed would never end.
		expect(looks("a.ts", "-/* a\n+// b\n return")[1]).toEqual(["// b: soft"]);
		expect(looks("a.ts", "-/* a\n+// b\n return")[2]).toEqual(["return: code-word"]);
	});

	it("keep every character of every line", () => {
		const diff =
			"-const a = `x\n-${b} </i>`;\n+\n+\tif (a < 1 && b) {}\n \n\\ No newline at end of file";
		const lines = hunksOf(`@@ -1 +1 @@\n${diff}`)[0]?.lines ?? [];

		expect(coloured("a.tsx", diff).map((line) => line.map(({ text }) => text).join(""))).toEqual(
			lines.map(({ text }) => text),
		);
	});
});
