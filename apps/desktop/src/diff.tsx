import { Fragment, type KeyboardEvent, use, useMemo, useRef, useState } from "react";
import { colouredLines, type Piece } from "./code-colours.ts";
import { type DiffLine, gapsOf, hunksOf } from "./diff-lines.ts";
import { LineNote, nameOf, NotesContext } from "./line-note.tsx";
import { MoreLines, useMoreLines } from "./more-lines.tsx";

const LINES: Record<DiffLine["kind"], { mark: string; name: string | null; look: string }> = {
	added: { mark: "+", name: "Added: ", look: "bg-ok-wash" },
	removed: { mark: "−", name: "Removed: ", look: "bg-bad-wash" },
	same: { mark: "", name: null, look: "" },
	note: { mark: "", name: null, look: "text-soft italic" },
};

type Props = {
	diff: string;
	path: string;
	// Gives the whole file as the diff leaves it. Null when it can't be read.
	readFile: (() => Promise<string>) | null;
};

export function Diff({ diff, path, readFile }: Props) {
	// Kept, or marking any file would colour every open one again, at 10 ms for 3,000 lines.
	const hunks = useMemo(
		() => hunksOf(diff).map((hunk) => ({ ...hunk, colours: colouredLines(hunk.lines, path) })),
		[diff, path],
	);
	const notesTo = use(NotesContext);
	const box = useRef<HTMLDivElement>(null);
	const more = useMoreLines({ box, diff, path, readFile });
	const gaps = gapsOf(hunks, more.fileLength);
	// The name of the line you write on, or of the one whose note was just added.
	const [noted, setNoted] = useState<{ name: string; isAdded: boolean }>();
	const firstNumbered = hunks[0]?.lines.find(({ number }) => number !== null);

	// The form goes away. Without a focus, Enter would open GitHub.
	function close(name: string, isAdded: boolean) {
		box.current?.querySelector<HTMLElement>(`[data-line="${name}"]`)?.focus();
		setNoted(isAdded ? { name, isAdded } : undefined);
	}

	function below(line: DiffLine) {
		const name = nameOf(line);

		if (notesTo === null || line.number === null || noted?.name !== name) {
			return null;
		}

		return noted.isAdded ? (
			<p className="bg-ok-wash px-3 py-2 font-sans text-sm text-ok" role="status">
				Note added to “Ask for changes”, below the changes. Send it from there.
			</p>
		) : (
			<LineNote
				to={notesTo}
				path={path}
				line={line}
				onAdded={() => close(name, true)}
				onClose={() => close(name, false)}
			/>
		);
	}

	const draw = (line: DiffLine, pieces: Piece[]) => (
		<>
			<Line
				line={line}
				pieces={pieces}
				isFirst={line === firstNumbered}
				onNote={notesTo === null ? null : () => setNoted({ name: nameOf(line), isAdded: false })}
			/>
			{below(line)}
		</>
	);

	return (
		<div
			ref={box}
			// Takes the focus when the button that had it goes away.
			tabIndex={-1}
			// Whole pixels, so what you read stays in place when lines open above it.
			className="overflow-hidden rounded-sm border border-line font-mono text-xs leading-4.5"
			onKeyDown={moveToLine}
		>
			{gaps.map((gap, index) => {
				const hunk = hunks[index];

				return (
					// A diff's parts never move.
					<Fragment key={index}>
						<MoreLines gap={gap} index={index} header={hunk?.header} more={more} draw={draw} />
						{hunk === undefined ? null : (
							<div data-hunk={index}>
								{hunk.lines.map((line, place) => (
									<Fragment key={place}>{draw(line, hunk.colours[place] ?? [])}</Fragment>
								))}
							</div>
						)}
					</Fragment>
				);
			})}
		</div>
	);
}

// The arrows go from line to line, as only the first is a stop of the Tab key.
function moveToLine(event: KeyboardEvent<HTMLDivElement>) {
	const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];

	if (by === undefined || !(event.target instanceof HTMLElement) || !event.target.dataset["line"]) {
		return;
	}

	// O(n) in lines of one file, a few thousand at most.
	const all = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-line]")];

	event.preventDefault();
	all[all.indexOf(event.target) + by]?.focus();
}

type LineProps = {
	line: DiffLine;
	pieces: Piece[];
	isFirst: boolean;
	// Null where it takes no note.
	onNote: (() => void) | null;
};

function Line({ line, pieces, isFirst, onNote }: LineProps) {
	const { kind, number } = line;
	const { mark, name, look } = LINES[kind];

	return (
		// Each cell has the row's air, not the row, so that a number is a target of 24px.
		<div
			className={`group/line grid grid-cols-[5ch_1ch_minmax(0,1fr)] gap-2 px-2 *:py-0.75 ${look}`}
		>
			{onNote === null || number === null ? (
				<span className="text-end text-soft select-none">{number}</span>
			) : (
				<button
					type="button"
					className="h-max min-h-0 rounded-none border-0 bg-transparent px-0 text-end font-[inherit] text-soft select-none group-hover/line:text-work group-hover/line:underline"
					aria-label={`Write a note on ${nameOf(line)}`}
					title="Write a note"
					tabIndex={isFirst ? 0 : -1}
					data-line={nameOf(line)}
					onClick={onNote}
				>
					{number}
				</button>
			)}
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
