import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { createContext, use, useRef } from "react";
import { flushSync } from "react-dom";
import { asleepOf, nextMonday, type Snooze, tomorrow, untilText } from "./snoozes.ts";

type Snoozes = {
	snoozes: Snooze[];
	onSnooze: (snooze: Snooze) => void;
	onWake: (key: string) => void;
};

export const SnoozesContext = createContext<Snoozes>({
	snoozes: [],
	onSnooze: () => {},
	onWake: () => {},
});

type Props = {
	// The key of what waits for you, and what it asks.
	of: string;
	ask: string;
	now: number;
	// Goes on to what waits next. Undefined when nothing does.
	onNext?: (() => void) | undefined;
};

const BUTTON =
	"h-9 w-max rounded-full border-0 bg-hover px-4.5 font-semibold text-ink inset-ring inset-ring-line hover:bg-panel";

const CHOICES: { value: string; label: string; end: (now: number) => number | null }[] = [
	{ value: "tomorrow", label: "Until tomorrow morning", end: tomorrow },
	{ value: "monday", label: "Until Monday", end: nextMonday },
	{ value: "change", label: "Until something changes", end: () => null },
];

// Quiets what waits for you, or wakes it.
export function SnoozeButton({ of, ask, now, onNext }: Props) {
	const { snoozes, onSnooze, onWake } = use(SnoozesContext);
	const box = useRef<HTMLDivElement>(null);
	const snooze = asleepOf(snoozes, now).has(of) ? snoozes.find(({ key }) => key === of) : undefined;

	// The button you pressed is gone after it, so the focus goes on to the one in its place.
	function thenFocus(change: () => void) {
		flushSync(change);
		box.current?.querySelector("button")?.focus();
	}

	function choose(value: string) {
		const choice = CHOICES.find((one) => one.value === value);

		if (choice === undefined) {
			return;
		}

		const sleep = () => onSnooze({ key: of, until: choice.end(now), ask });

		if (onNext === undefined) {
			thenFocus(sleep);
		} else {
			sleep();
			onNext();
		}
	}

	const wake = () => thenFocus(() => onWake(of));

	// A press, so the menu opens on its first choice as it does from the keyboard.
	useShortcut("s", () => box.current?.querySelector("button")?.click(), {
		when: () => isReachable(box.current),
	});

	return (
		<div ref={box} className="grid justify-items-end gap-1.5">
			{snooze === undefined ? (
				<Menu onAction={choose}>
					<MenuTrigger className={BUTTON} aria-keyshortcuts="S" title="S">
						Snooze
					</MenuTrigger>
					<MenuContent align="end" finalFocus={() => box.current?.querySelector("button") ?? null}>
						{CHOICES.map(({ value, label }) => (
							<MenuItem key={value} value={value}>
								{label}
							</MenuItem>
						))}
					</MenuContent>
				</Menu>
			) : (
				<>
					<button type="button" className={BUTTON} aria-keyshortcuts="S" title="S" onClick={wake}>
						Wake
					</button>
					<p className="text-sm text-soft">Snoozed {untilText(snooze, now)}</p>
				</>
			)}
		</div>
	);
}

// Not in a pane that a narrow window hides, nor under a dialog.
const isReachable = (element: HTMLElement | null) =>
	element !== null &&
	element.checkVisibility() &&
	[...document.querySelectorAll('[role$="dialog"][data-open]')].every((dialog) =>
		dialog.contains(element),
	);
