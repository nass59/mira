import {
	createResizableController,
	Resizable,
	ResizableHandle,
	ResizablePanel,
} from "@ui-sdk/react/resizable";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { type ReactNode, useEffect, useRef, useState } from "react";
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
	// Only shows where everything goes: nothing in it can be used or read out.
	inert?: boolean;
	// `onShow` goes to another item without reading it: the focus goes to its row.
	children: (onOpen: (key: string) => void, onShow: (key: string) => void) => ReactNode;
};

// Alone in a narrow window, whatever its size beside the other: that one is an inline style.
const PANEL = "p-0 max-wide:flex-1!";

// The widths a click on the line goes through, for a hand that can't drag: the narrowest, the usual and the widest.
const NARROWEST = 300;
const WIDTHS = [NARROWEST, 396, 640];

// A list, and beside it what you chose there. You can move the line between them, and Mira remembers where it was. A
// narrow window shows one of the two.
export function Panes({
	opened,
	isReading,
	onOpen,
	list,
	label = "Opened task",
	inert = false,
	children,
}: Props) {
	const listPane = useRef<HTMLDivElement>(null);
	const openedPane = useRef<HTMLDivElement>(null);
	const back = useRef<HTMLButtonElement>(null);
	const [sizes] = useState(() => createResizableController());
	const openedRow = () => listPane.current?.querySelector<HTMLElement>("[aria-current]");
	const mainLink = () => openedPane.current?.querySelector<HTMLElement>("[data-main-link]");

	// It may start on a row far down the list.
	useEffect(() => {
		openedRow()?.scrollIntoView({ block: "nearest" });
	}, []);

	function open(key: string) {
		// What you pressed there is gone once another item is opened.
		const isFromOpened = openedPane.current?.contains(document.activeElement) === true;

		flushSync(() => onOpen(key, true));

		// In a wide window the focus stays on the row.
		if (isFromOpened || isShown(back.current)) {
			(mainLink() ?? back.current)?.focus();
		}
	}

	function show(key: string) {
		flushSync(() => onOpen(key, false));
		openedRow()?.focus();
	}

	function nextWidth() {
		const now = listPane.current?.getBoundingClientRect().width ?? 0;
		// A size is rarely a whole number of pixels.
		const wider = WIDTHS.find((width) => width > now + 1);

		// The window may have no room for a wider one. Then it starts again too.
		if (wider === undefined || !sizes.resize("list", `${wider}px`)) {
			sizes.resize("list", `${NARROWEST}px`);
		}
	}

	function goBack() {
		if (opened !== undefined) {
			show(opened);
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
		<Resizable
			className="min-h-0 flex-1 rounded-none border-0"
			data-full="panes"
			inert={inert}
			// Home and History share one size.
			autoSaveId="list"
			controller={sizes}
			// The size you chose comes back with a wide window. Until then CSS keeps both sides usable.
			onLayoutChange={(_, details) => {
				if (details.reason === "resize") {
					details.cancel();
				}
			}}
		>
			<ResizablePanel
				id="list"
				ref={listPane}
				className={`${PANEL} wide:max-w-160! wide:min-w-75! ${isReading ? "max-wide:hidden" : ""}`}
				defaultSize="396px"
				minSize="300px"
				maxSize="640px"
			>
				<section
					className="h-full overflow-y-auto rounded-2xl border border-line bg-page px-2 pt-2 pb-5 **:focus-visible:-outline-offset-2"
					aria-label="Tasks"
				>
					{list(open)}
				</section>
			</ResizablePanel>
			<ResizableHandle
				className="group grid w-2 place-items-center bg-transparent shadow-none outline-none max-wide:hidden"
				aria-label="Resize the list"
				title="Drag to resize the list, or click for the next width"
				onClick={nextWidth}
			>
				<span className="h-8 w-1 rounded-full bg-soft group-hover:bg-ink group-focus-visible:h-16 group-focus-visible:bg-work" />
			</ResizableHandle>
			<ResizablePanel
				id="opened"
				ref={openedPane}
				className={`${PANEL} wide:min-w-105! ${isReading ? "" : "max-wide:hidden"}`}
				minSize="420px"
			>
				{/* Another item starts at its top. `grid-cols-1` lets what is inside get narrower than its longest line. */}
				<section
					key={opened}
					className="grid h-full grid-cols-1 content-start gap-3.5 overflow-y-auto rounded-2xl border border-line bg-page px-7 pt-6 pb-8"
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
					{children(open, show)}
				</section>
			</ResizablePanel>
		</Resizable>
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
