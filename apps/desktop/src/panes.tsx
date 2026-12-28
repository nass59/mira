import { type ReactNode, useRef } from "react";
import { flushSync } from "react-dom";

type Props = {
	// The key of what is beside the list.
	opened: string | undefined;
	// Whether a narrow window shows it, in place of the list.
	isReading: boolean;
	onOpen: (key: string) => void;
	onBack: () => void;
	// Its opened row has `aria-current`.
	list: (onOpen: (key: string) => void) => ReactNode;
	// Names what is beside the list.
	label?: string;
	children: ReactNode;
};

// A list, and beside it what you chose there. A narrow window shows one of the two.
export function Panes({
	opened,
	isReading,
	onOpen,
	onBack,
	list,
	label = "Opened task",
	children,
}: Props) {
	const listPane = useRef<HTMLElement>(null);
	const back = useRef<HTMLButtonElement>(null);

	function open(key: string) {
		flushSync(() => onOpen(key));
		// Does nothing in a wide window, where the button is hidden: the focus stays on the row.
		back.current?.focus();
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
				className={`grid content-start gap-3.5 overflow-y-auto rounded-2xl border border-line bg-page px-7 pt-6 pb-8 ${isReading ? "" : "max-wide:hidden"}`}
				aria-label={label}
			>
				<button
					ref={back}
					type="button"
					className="w-max py-1 text-work wide:hidden"
					onClick={() => {
						flushSync(onBack);
						listPane.current?.querySelector<HTMLElement>("[aria-current]")?.focus();
					}}
				>
					← Back to the list
				</button>
				{children}
			</section>
		</div>
	);
}
