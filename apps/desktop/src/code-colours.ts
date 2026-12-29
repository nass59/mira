import { common, createLowlight } from "lowlight";
import type { DiffLine } from "./diff-lines.ts";

// Part of a line in one colour. Null is the colour of plain text.
export type Piece = { text: string; look: string | null };

const lowlight = createLowlight(common);

lowlight.registerAlias({ json: ["jsonl"], markdown: ["mdx"] });

const NAME = "text-code-name";
const NUMBER = "text-code-number";
const STRING = "text-code-string";
const WORD = "text-code-word";

// By what highlight.js calls each part. One that is not here looks like what it is in.
const LOOKS = new Map<string, string | null>([
	["hljs-comment", "text-soft"],
	["hljs-quote", "text-soft"],
	["hljs-keyword", WORD],
	["hljs-built_in", WORD],
	["hljs-type", WORD],
	["hljs-meta", WORD],
	["hljs-bullet", WORD],
	["hljs-selector-tag", WORD],
	["hljs-string", STRING],
	["hljs-regexp", STRING],
	["hljs-code", STRING],
	["hljs-link", STRING],
	["hljs-number", NUMBER],
	["hljs-literal", NUMBER],
	["hljs-symbol", NUMBER],
	["hljs-variable", NUMBER],
	["hljs-template-variable", NUMBER],
	["hljs-title", NAME],
	["hljs-name", NAME],
	["hljs-attr", NAME],
	["hljs-attribute", NAME],
	["hljs-property", NAME],
	["hljs-section", NAME],
	["hljs-selector-class", NAME],
	["hljs-selector-id", NAME],
	// Code inside a string.
	["hljs-subst", null],
]);

type Nodes = ReturnType<typeof lowlight.highlight>["children"];

// The pieces of each line of a hunk. A language we don't know stays plain.
// O(n) in characters: 20 ms for 3,700 lines, measured in Bun.
// ponytail: a hunk that starts inside a comment or a string gets wrong colours, as only the whole file could tell.
export function colouredLines(lines: DiffLine[], path: string): Piece[][] {
	const coloured = lines.map(({ text }): Piece[] => [{ text, look: null }]);
	const language = languageOf(path);

	if (!lowlight.registered(language)) {
		return coloured;
	}

	// The old code and the new code each read as a whole, but not mixed.
	for (const side of ["removed", "added"]) {
		if (!lines.some(({ kind }) => kind === side)) {
			continue;
		}

		const ofSide = [...lines.entries()].filter(([, { kind }]) => kind === side || kind === "same");
		const code = ofSide.map(([, { text }]) => text).join("\n");
		const pieces = linesOf(lowlight.highlight(language, code).children);

		for (const [place, [index]] of ofSide.entries()) {
			coloured[index] = pieces[place] ?? [];
		}
	}

	return coloured;
}

// Its extension, or its whole name when it has none, such as "Makefile".
const languageOf = (path: string) => path.toLowerCase().split(/[./]/).at(-1) ?? "";

function linesOf(tree: Nodes): Piece[][] {
	let line: Piece[] = [];
	const lines = [line];

	function add(text: string, look: string | null) {
		const last = line.at(-1);

		// Fewer elements to draw.
		if (last?.look === look) {
			last.text += text;
		} else if (text !== "") {
			line.push({ text, look });
		}
	}

	// As deep as the code nests strings and other languages.
	function walk(nodes: Nodes, look: string | null) {
		for (const node of nodes) {
			if (node.type === "element") {
				walk(node.children, lookOf(node.properties["className"], look));
			} else if (node.type === "text") {
				const [first = "", ...others] = node.value.split("\n");

				add(first, look);

				for (const text of others) {
					line = [];
					lines.push(line);
					add(text, look);
				}
			}
		}
	}

	walk(tree, null);

	return lines;
}

function lookOf(className: unknown, around: string | null): string | null {
	const look = Array.isArray(className) ? LOOKS.get(className[0]) : undefined;

	return look === undefined ? around : look;
}
