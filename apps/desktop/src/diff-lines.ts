export type DiffLine = {
	kind: "added" | "removed" | "same" | "note";
	// Its number in the new file, or in the old one when it was removed. Null for a note.
	number: number | null;
	text: string;
};

// What follows a "@@" line, up to the next one.
export type Hunk = { header: string; lines: DiffLine[] };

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
			hunks.push({ header: line, lines: [] });
			continue;
		}

		const text = line.slice(1);
		const lines = hunks.at(-1)?.lines;

		// Every other line starts with what it is. A note is git's own, such as "No newline at end of file".
		switch (line[0]) {
			case "+":
				lines?.push({ kind: "added", number: after++, text });
				break;
			case "-":
				lines?.push({ kind: "removed", number: before++, text });
				break;
			case "\\":
				lines?.push({ kind: "note", number: null, text: text.trim() });
				break;
			case " ":
				lines?.push({ kind: "same", number: after++, text });
				before++;
				break;
		}
	}

	return hunks;
}
