import { Fragment, type ReactNode, type RefObject, useState } from "react";
import { flushSync } from "react-dom";
import { colouredLines, type Piece } from "./code-colours.ts";
import { type DiffLine, type Gap, hiddenIn, type Opened } from "./diff-lines.ts";
import { Notice } from "./notice.tsx";

const STEP = 20;
const CLOSED: Opened = { start: 0, end: 0 };

type Side = "start" | "end";

type File = { lines: DiffLine[]; colours: Piece[][] };

// All of it is about one diff: a newer one starts afresh.
type State = {
	diff: string;
	file?: File;
	opened: ReadonlyMap<number, Opened>;
	// The button that waits for GitHub, or got no answer.
	asked?: { index: number; side: Side; failed: boolean };
};

type Options = {
	box: RefObject<HTMLDivElement | null>;
	diff: string;
	path: string;
	readFile: (() => Promise<string>) | null;
};

// The lines you asked for around the hunks of a diff. The file is fetched the first time you ask.
export function useMoreLines({ box, diff, path, readFile }: Options) {
	const [state, setState] = useState<State>({ diff, opened: new Map() });
	const { file, opened, asked }: State = state.diff === diff ? state : { diff, opened: new Map() };

	async function show(index: number, side: Side, count: number, button: HTMLElement) {
		if (readFile === null || (asked !== undefined && !asked.failed)) {
			return;
		}

		// What you read: the hunk that the new lines go next to.
		const hunk = box.current?.querySelector(`[data-hunk="${side === "end" ? index : index - 1}"]`);
		let read = file;

		if (read === undefined) {
			// The message of the last failure goes away.
			holdStill(hunk, () => setState({ diff, opened, asked: { index, side, failed: false } }));

			try {
				read = fileOf(await readFile(), path);
			} catch (error) {
				console.error(error);
				holdStill(hunk, () => setState({ diff, opened, asked: { index, side, failed: true } }));

				return;
			}
		}

		const before = opened.get(index) ?? CLOSED;
		const next = new Map(opened).set(index, { ...before, [side]: before[side] + count });
		const hadFocus = document.activeElement === button;

		holdStill(hunk, () => setState({ diff, file: read, opened: next }));

		if (hadFocus && !button.isConnected) {
			const line = hunk?.querySelector<HTMLElement>("[data-line]");

			(line ?? box.current)?.focus({ preventScroll: true });
		}
	}

	return { file, fileLength: file?.lines.length, opened, asked, canShow: readFile !== null, show };
}

// O(n) in lines of the file. Coloured as a whole, so a comment that starts far above still looks like one.
function fileOf(text: string, path: string): File {
	const texts = text.split("\n");

	if (texts.at(-1) === "") {
		texts.pop();
	}

	const linesAs = (kind: DiffLine["kind"]) =>
		texts.map((line, index): DiffLine => ({ kind, number: index + 1, text: line }));

	// Only a side of a diff gets colours, so it is coloured as if it were all new.
	return { lines: linesAs("same"), colours: colouredLines(linesAs("added"), path) };
}

// Scrolls by as much as `change` moves the element. Safari does not do it by itself.
function holdStill(element: Element | null | undefined, change: () => void) {
	const before = element?.getBoundingClientRect().top ?? 0;

	flushSync(change);

	const moved = (element?.getBoundingClientRect().top ?? 0) - before;
	const pane = moved === 0 ? undefined : paneOf(element);

	if (pane !== undefined) {
		pane.scrollTop += moved;
	}
}

// The part of the window that scrolls. O(n) in the elements around it, a dozen.
function paneOf(element: Element | null | undefined): Element | undefined {
	for (let one = element?.parentElement; one != null; one = one.parentElement) {
		if (["auto", "scroll"].includes(getComputedStyle(one).overflowY)) {
			return one;
		}
	}

	return undefined;
}

type Props = {
	gap: Gap;
	// Which gap it is: the one before the hunk of that index, or after the last hunk.
	index: number;
	// Of the hunk below. Undefined after the last one.
	header: string | undefined;
	more: ReturnType<typeof useMoreLines>;
	draw: (line: DiffLine, pieces: Piece[]) => ReactNode;
};

// The lines of a gap that you asked for, and between them the buttons that show more.
export function MoreLines({ gap, index, header, more, draw }: Props) {
	const { file, asked, canShow, show } = more;
	const opened = more.opened.get(index);
	const hidden = hiddenIn(gap, opened ?? CLOSED);
	const isAsking = asked?.index === index && !asked.failed;
	const hasFailed = asked?.index === index && asked.failed;

	// Both ends are in the file's numbers, which start at 1.
	const linesOf = (from: number, to: number) =>
		opened === undefined
			? null
			: file?.lines
					.slice(from - 1, to)
					.map((line, place) => (
						<Fragment key={line.number}>
							{draw(line, file.colours[from - 1 + place] ?? [])}
						</Fragment>
					));

	const button = (side: Side, count: number, label: string) => (
		<button
			key={side}
			type="button"
			className="min-h-6 rounded-none border-0 bg-transparent p-0 font-sans text-xs text-work underline"
			aria-disabled={isAsking}
			onClick={(event) => void show(index, side, count, event.currentTarget)}
		>
			{isAsking && asked.side === side ? "Asking GitHub…" : label}
		</button>
	);

	function buttons({ first, last }: Gap) {
		if (last === null) {
			return button("start", STEP, `Show more after line ${first - 1}`);
		}

		const count = last - first + 1;

		if (count <= STEP) {
			const label = count === 1 ? `Show line ${first}` : `Show lines ${first}–${last}`;

			return button(header === undefined ? "start" : "end", count, label);
		}

		return (
			<>
				{first === 1 ? null : button("start", STEP, `Show more after line ${first - 1}`)}
				{header === undefined ? null : button("end", STEP, `Show more before line ${last + 1}`)}
			</>
		);
	}

	const title = opened === undefined ? header : undefined;
	const isEnd = header === undefined && file !== undefined && hidden === undefined;

	return (
		<>
			{linesOf(gap.first, hidden === undefined ? (gap.last ?? 0) : hidden.first - 1)}
			{title === undefined && !isEnd && (hidden === undefined || !canShow) ? null : (
				<div className="flex flex-wrap items-center gap-x-4 bg-panel px-2 py-px text-soft">
					{title === undefined ? null : <p className="wrap-anywhere">{title}</p>}
					{isEnd ? <p className="font-sans">End of the file</p> : null}
					{hidden === undefined || !canShow ? null : buttons(hidden)}
				</div>
			)}
			{hasFailed ? (
				<div className="font-sans text-sm">
					<Notice isAlert>GitHub does not answer, so Mira can't show more of this file.</Notice>
				</div>
			) : null}
			{hidden === undefined || hidden.last === null || gap.last === null
				? null
				: linesOf(hidden.last + 1, gap.last)}
		</>
	);
}
