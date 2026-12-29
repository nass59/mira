import { ANSWER_LIMIT } from "@mira/contract/api";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Textarea } from "@ui-sdk/react/textarea";
import { createContext } from "react";
import { type Draft, useDrafts } from "./answers.tsx";
import type { DiffLine } from "./diff-lines.ts";
import { Notice } from "./notice.tsx";

// The draft that notes on the lines of a diff go into. Null where they can't be sent.
export const NotesContext = createContext<string | null>(null);

// Minified code may be one line of a megabyte.
const QUOTE_LIMIT = 200;

// As Markdown. Between more backticks than it has, so nothing in it does anything on GitHub, such as naming someone.
function quoted(code: string): string {
	const longest = Math.max(0, ...(code.match(/`+/g) ?? []).map((run) => run.length));
	const marks = "`".repeat(longest + 1);
	const room = longest === 0 ? "" : " ";

	return `${marks}${room}${code}${room}${marks}`;
}

export const nameOf = ({ kind, number }: DiffLine) =>
	kind === "removed" ? `removed line ${number}` : `line ${number}`;

// What the factory reads: where, what is there, then what you wrote.
export function noteOn(path: string, line: DiffLine, note: string): string {
	const code = line.text.trim();
	const cut = code.length > QUOTE_LIMIT ? `${code.slice(0, QUOTE_LIMIT)}…` : code;
	const place = `${quoted(path)}, ${nameOf(line)}`;

	return `${place}${cut === "" ? "" : `, ${quoted(cut)}`}:\n${note.trim()}`;
}

const canTakeNotes = (draft: Draft | undefined) =>
	draft === undefined || ["writing", "not_sent", "not_waiting"].includes(draft.status);

type Props = {
	// Where the notes go.
	to: string;
	path: string;
	line: DiffLine;
	onAdded: () => void;
	onClose: () => void;
};

// Adds what you write to the text of "Ask for changes", where you send it. Closing it keeps what you wrote.
export function LineNote({ to, path, line, onAdded, onClose }: Props) {
	const { drafts, onDraft } = useDrafts();
	const key = `${to}/${path}/${nameOf(line)}`;
	const note = drafts.get(key)?.text ?? "";
	const request = drafts.get(to);
	const text = [request?.text.trimEnd() ?? "", noteOn(path, line, note)]
		.filter(Boolean)
		.join("\n\n");
	const problem = problemOf(request, text);

	const write = (next: string) => onDraft(key, { id: key, text: next, status: "writing" });

	function add() {
		if (note.trim() === "" || problem !== null) {
			return;
		}

		onDraft(to, { id: request?.id ?? crypto.randomUUID(), text, status: "writing" });
		write("");
		onAdded();
	}

	return (
		<form
			className="grid gap-2.5 border-y border-line bg-page p-3 font-sans text-base"
			onSubmit={(event) => {
				event.preventDefault();
				add();
			}}
		>
			<Field>
				<FieldLabel>Note on {nameOf(line)}</FieldLabel>
				<Textarea autoFocus autoResize className="max-h-80" value={note} onValueChange={write} />
			</Field>
			{problem === null ? null : <Notice isAlert>{problem}</Notice>}
			<div className="flex gap-2">
				<button type="submit" className={BUTTON} disabled={note.trim() === "" || problem !== null}>
					Add note
				</button>
				<button type="button" className={BUTTON} onClick={onClose}>
					Close
				</button>
			</div>
		</form>
	);
}

const BUTTON =
	"w-max rounded-full bg-hover px-4.5 py-2 font-semibold inset-ring inset-ring-line enabled:hover:bg-panel disabled:text-soft";

function problemOf(request: Draft | undefined, text: string): string | null {
	if (!canTakeNotes(request)) {
		return "You already sent your request for changes, so it takes no more notes.";
	}

	return text.length > ANSWER_LIMIT
		? "Your request for changes would be too long for GitHub with this note."
		: null;
}
