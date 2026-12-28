import { useShortcut } from "@ui-sdk/react/shortcuts";
import { type ReactNode, useEffect, useRef } from "react";
import { flushSync } from "react-dom";

type Props = {
	// The key of what is beside the list.
	opened: string | undefined;
	// Whether a narrow window shows it, in place of the list.
	isReading: boolean;
	// Chooses what is beside the list, and whether to read it in a narrow window.
	onOpen: (key: string, isReading: boolean) => void;
	// Its rows have `data-row`, their key, and its opened row has `aria-current`.
	list: (onOpen: (key: string) => void) => ReactNode;
	// Names what is beside the list.
	label?: string;
	children: ReactNode;
};

// A list, and beside it what you chose there. A narrow window shows one of the two.
export function Panes({ opened, isReading, onOpen, list, label = "Opened task", children }: Props) {
	const listPane = useRef<HTMLElement>(null);
	const openedPane = useRef<HTMLElement>(null);
	const back = useRef<HTMLButtonElement>(null);
	const openedRow = () => listPane.current?.querySelector<HTMLElement>("[aria-current]");
	const mainLink = () => openedPane.current?.querySelector<HTMLElement>("[data-main-link]");

	// It may start on a row far down the list.
	useEffect(() => {
		openedRow()?.scrollIntoView({ block: "nearest" });
	}, []);

	function open(key: string) {
		flushSync(() => onOpen(key, true));

		// In a wide window the focus stays on the row.
		if (isShown(back.current)) {
			(mainLink() ?? back.current)?.focus();
		}
	}

	function goBack() {
		if (opened !== undefined) {
			flushSync(() => onOpen(opened, false));
			openedRow()?.focus();
		}
	}

	function move(by: 1 | -1) {
		const next = rowAfter(listPane.current, openedRow(), by);
		const key = next?.dataset["row"];

		if (key !== undefined) {
			onOpen(key, false);
			next?.focus();
		}
	}

	// Nothing has the focus when Mira opens. Elsewhere, such as in the projects, these keys have another use.
	const isOnList = () =>
		document.activeElement === document.body ||
		listPane.current?.contains(document.activeElement) === true;
	const isOnOpened = () =>
		document.activeElement === document.body || document.activeElement === openedRow();

	useShortcut("ArrowDown", () => move(1), {
		repeat: true,
		when: () => !isReadingOnly() && isOnList(),
	});
	useShortcut("ArrowUp", () => move(-1), {
		repeat: true,
		when: () => !isReadingOnly() && isOnList(),
	});
	useShortcut("Escape", goBack, { when: isReadingOnly });
	useShortcut(
		"Enter",
		() => {
			if (isShown(openedPane.current)) {
				mainLink()?.click();
			} else if (opened !== undefined) {
				open(opened);
			}
		},
		{ when: isOnOpened },
	);

	// A narrow window that shows what you opened, and not the list.
	function isReadingOnly(): boolean {
		return !isShown(listPane.current);
	}

	return (
		<div
			className="grid min-h-0 flex-1 grid-cols-1 gap-2 wide:grid-cols-[396px_minmax(0,1fr)]"
			data-full="panes"
		>
			<section
				ref={listPane}
				className={`overflow-y-auto rounded-2xl border border-line bg-page px-2 pt-2 pb-5 **:focus-visible:-outline-offset-2 ${isReading ? "max-wide:hidden" : ""}`}
				aria-label="Tasks"
			>
				{list(open)}
			</section>
			{/* Another item starts at its top. */}
			<section
				key={opened}
				ref={openedPane}
				className={`grid content-start gap-3.5 overflow-y-auto rounded-2xl border border-line bg-page px-7 pt-6 pb-8 ${isReading ? "" : "max-wide:hidden"}`}
				aria-label={label}
			>
				<button
					ref={back}
					type="button"
					className="w-max py-1 text-work wide:hidden"
					onClick={goBack}
				>
					← Back to the list
				</button>
				{children}
			</section>
		</div>
	);
}

const isShown = (element: HTMLElement | null) =>
	element !== null && getComputedStyle(element).display !== "none";

// The row before or after the one with the focus, or else after the opened one. Those of a folded group don't count.
function rowAfter(
	list: HTMLElement | null,
	opened: HTMLElement | null | undefined,
	by: 1 | -1,
): HTMLElement | undefined {
	const rows = [...(list?.querySelectorAll<HTMLElement>("[data-row]") ?? [])].filter(
		(row) => row.closest("details:not([open])") === null,
	);
	const focused = rows.findIndex((row) => row === document.activeElement);
	const from = focused === -1 ? rows.findIndex((row) => row === opened) : focused;

	return from === -1 ? rows[0] : rows[from + by];
}
