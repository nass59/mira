import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { createContext, use, useRef } from "react";
import { flushSync } from "react-dom";
import { isReachable } from "./reachable.ts";
import { useSingleKey } from "./single-keys.tsx";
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

// Rarely used, so only an icon, but with the shape of a button.
const BUTTON =
	"relative grid size-9 flex-none place-items-center rounded-full border-0 bg-hover p-0 text-soft inset-ring inset-ring-line hover:bg-panel hover:text-ink data-open:text-ink";

const CHOICES: { value: string; label: string; end: (now: number) => number | null }[] = [
	{ value: "tomorrow", label: "Until tomorrow morning", end: tomorrow },
	{ value: "monday", label: "Until Monday", end: nextMonday },
	{ value: "change", label: "Until something changes", end: () => null },
];

// Quiets what waits for you, or wakes it.
export function SnoozeButton({ of, ask, now, onNext }: Props) {
	const { snoozes, onSnooze, onWake } = use(SnoozesContext);
	const box = useRef<HTMLDivElement>(null);
	const { key: shortcut, hint } = useSingleKey("s");
	const titled = (does: string) => ({
		...hint,
		title: shortcut === null ? does : `${does} (${hint.title})`,
	});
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
	useShortcut(shortcut, () => box.current?.querySelector("button")?.click(), {
		// It may be in the dialog that covers World.
		layer: box,
		when: () => isReachable(box.current),
	});

	return (
		<div ref={box} className="flex items-center gap-2">
			{snooze === undefined ? (
				<Menu onAction={choose}>
					<MenuTrigger className={BUTTON} {...titled("Snooze")}>
						<Moon />
						<span className="sr-only">Snooze</span>
					</MenuTrigger>
					<MenuContent
						align="start"
						finalFocus={() => box.current?.querySelector("button") ?? null}
					>
						{CHOICES.map(({ value, label }) => (
							<MenuItem key={value} value={value}>
								{label}
							</MenuItem>
						))}
					</MenuContent>
				</Menu>
			) : (
				<>
					<button type="button" className={BUTTON} {...titled("Wake")} onClick={wake}>
						<Moon isFull />
						<span className="sr-only">Wake</span>
					</button>
					<p className="relative text-sm text-soft">
						<span className="sr-only">Snoozed </span>
						{untilText(snooze, now)}
					</p>
				</>
			)}
		</div>
	);
}

// Full while it sleeps.
function Moon({ isFull = false }: { isFull?: boolean }) {
	return (
		<svg
			viewBox="0 0 16 16"
			className={`size-4.5 stroke-current stroke-[1.4] [stroke-linejoin:round] ${isFull ? "fill-current" : "fill-none"}`}
			aria-hidden="true"
		>
			<path d="M13.6 9.6A6 6 0 1 1 6.4 2.4a4.8 4.8 0 0 0 7.2 7.2Z" />
		</svg>
	);
}
