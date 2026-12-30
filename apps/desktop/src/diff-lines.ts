export type DiffLine = {
	kind: "added" | "removed" | "same" | "note";
	// Its number in the new file, or in the old one when it was removed. Null for a note.
	number: number | null;
	text: string;
};

// What follows a "@@" line, up to the next one.
export type Hunk = {
	header: string;
	lines: DiffLine[];
	// Its first line in the new file, and the one after its last.
	from: number;
	next: number;
};

const HEADER = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

// O(n) in lines of one file. GitHub gives no diff beyond a few thousand.
export function hunksOf(diff: string): Hunk[] {
	const hunks: Hunk[] = [];
	let before = 0;
	let after = 0;

	for (const line of diff.split("\n")) {
		const header = HEADER.exec(line);

		if (header !== null) {
			before = Number(header[1]);
			after = Number(header[2]);
			// An emptied file has "+0,0".
			hunks.push({ header: line, lines: [], from: after || 1, next: after || 1 });
			continue;
		}

		const text = line.slice(1);
		const hunk = hunks.at(-1);

		if (hunk === undefined) {
			continue;
		}

		const { lines } = hunk;

		// Every other line starts with what it is. A note is git's own, such as "No newline at end of file".
		switch (line[0]) {
			case "+":
				lines.push({ kind: "added", number: after++, text });
				hunk.next = after;
				break;
			case "-":
				lines.push({ kind: "removed", number: before++, text });
				break;
			case "\\":
				lines.push({ kind: "note", number: null, text: text.trim() });
				break;
			case " ":
				lines.push({ kind: "same", number: after++, text });
				hunk.next = after;
				before++;
				break;
		}
	}

	return hunks;
}

// Lines of the new file that the diff leaves out: before a hunk, or after the last one. Empty when `last` is before
// `first`. Null when only the file can tell where it ends.
export type Gap = { first: number; last: number | null };

// Git shows this many unchanged lines after a change, or fewer where the file ends.
const CONTEXT = 3;

// One before each hunk, then the one after the last.
export function gapsOf(hunks: Hunk[], fileLength?: number): Gap[] {
	const end = hunks.at(-1);

	if (end === undefined) {
		return [];
	}

	const after = end.lines.slice(-CONTEXT);
	const isEnd = after.length < CONTEXT || after.some(({ kind }) => kind !== "same");
	const last = isEnd ? end.next - 1 : (fileLength ?? null);

	return [
		...hunks.map(({ from }, index) => ({ first: hunks[index - 1]?.next ?? 1, last: from - 1 })),
		{ first: end.next, last },
	];
}

// How many lines of a gap you asked for, from its start and from its end.
export type Opened = { start: number; end: number };

// What is still hidden in the middle of it. Undefined when nothing is.
export function hiddenIn({ first, last }: Gap, { start, end }: Opened): Gap | undefined {
	if (last === null) {
		return { first, last };
	}

	const hidden = { first: first + start, last: last - end };

	return hidden.first > hidden.last ? undefined : hidden;
}
