import { useMemo } from "react";
import { colouredLines, type Piece } from "./code-colours.ts";
import { type DiffLine, hunksOf } from "./diff-lines.ts";

const LINES: Record<DiffLine["kind"], { mark: string; name: string | null; look: string }> = {
	added: { mark: "+", name: "Added: ", look: "bg-ok-wash" },
	removed: { mark: "−", name: "Removed: ", look: "bg-bad-wash" },
	same: { mark: "", name: null, look: "" },
	note: { mark: "", name: null, look: "text-soft italic" },
};

export function Diff({ diff, path }: { diff: string; path: string }) {
	// Kept, or marking any file would colour every open one again, at 10 ms for 3,000 lines.
	const hunks = useMemo(
		() => hunksOf(diff).map((hunk) => ({ ...hunk, colours: colouredLines(hunk.lines, path) })),
		[diff, path],
	);

	return (
		<div className="overflow-hidden rounded-sm border border-line font-mono text-xs">
			{hunks.map(({ header, lines, colours }) => (
				<div key={header}>
					<p className="bg-panel px-2 py-1 wrap-anywhere text-soft">{header}</p>
					{lines.map((line, index) => (
						// The lines of a diff never move.
						<Line key={index} line={line} pieces={colours[index] ?? []} />
					))}
				</div>
			))}
		</div>
	);
}

type LineProps = { line: DiffLine; pieces: Piece[] };

function Line({ line: { kind, number }, pieces }: LineProps) {
	const { mark, name, look } = LINES[kind];

	return (
		<div className={`grid grid-cols-[5ch_1ch_minmax(0,1fr)] gap-2 px-2 ${look}`}>
			<span className="text-end text-soft select-none">{number}</span>
			<span className="select-none" aria-hidden="true">
				{mark}
			</span>
			<span className="wrap-anywhere whitespace-pre-wrap">
				{name === null ? null : <span className="sr-only select-none">{name}</span>}
				{pieces.map(({ text, look }, index) =>
					look === null ? (
						text
					) : (
						<span key={index} className={look}>
							{text}
						</span>
					),
				)}
			</span>
		</div>
	);
}
