import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogTitle,
	DialogTrigger,
} from "@ui-sdk/react/dialog";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { use, useRef } from "react";
import { focusAfter } from "./find.tsx";
import { SingleKeysContext, useSingleKey } from "./single-keys.tsx";

// Each is listened to where it acts.
const SHORTCUTS: { keys: string[]; does: string; isSingle?: boolean }[] = [
	{ keys: ["⌘K"], does: "Find a task, pull request, project or screen" },
	{ keys: ["⌘1", "⌘2", "⌘3"], does: "Go to Home, World or History" },
	{ keys: ["↑", "↓"], does: "Move through the list" },
	{ keys: ["Enter"], does: "Open the main link on GitHub" },
	{ keys: ["M"], does: "Merge what is open, once you confirm", isSingle: true },
	{ keys: ["A"], does: "Answer the factory's question", isSingle: true },
	{ keys: ["C"], does: "Ask for changes", isSingle: true },
	{ keys: ["S"], does: "Snooze what is open, or wake it", isSingle: true },
	{ keys: ["Esc"], does: "Close what is open, or go back to the list in a narrow window" },
	{ keys: ["⌘+", "⌘−", "⌘0"], does: "Make everything larger, smaller, or its usual size" },
	{ keys: ["?"], does: "Show these shortcuts", isSingle: true },
];

// Lists every shortcut, from a button or with `?`.
export function Shortcuts() {
	const before = useRef<Element | null>(null);
	const { isOn, onChange } = use(SingleKeysContext);
	const { key } = useSingleKey("?");

	return (
		<Dialog
			onOpenChange={(open) => {
				if (open) {
					before.current = document.activeElement;
				}
			}}
		>
			<DialogTrigger
				{...(key !== null && { shortcut: key })}
				className="mr-1.5 size-7 flex-none rounded-full border-0 bg-transparent p-0 text-sm font-semibold text-soft hover:bg-hover hover:text-ink"
				aria-label="Shortcuts"
				title={isOn ? "Shortcuts (?)" : "Shortcuts"}
			>
				?
			</DialogTrigger>
			<DialogBackdrop />
			<DialogContent
				className="w-[min(520px,calc(100%-2rem))] bg-page"
				finalFocus={() => focusAfter(before.current)}
			>
				<div className="flex items-center justify-between">
					<DialogTitle>Shortcuts</DialogTitle>
					<DialogClose>Close</DialogClose>
				</div>
				<dl className="grid grid-cols-[max-content_minmax(0,1fr)] items-baseline gap-x-5 gap-y-2.5">
					{SHORTCUTS.map(({ keys, does, isSingle = false }) => (
						<div key={does} className="col-span-2 grid grid-cols-subgrid">
							<dt className="flex items-start gap-1">
								{keys.map((key) => (
									<kbd
										key={key}
										className="min-w-6 rounded-sm bg-hover px-1.5 py-0.5 text-center font-[inherit] text-sm inset-ring inset-ring-line"
									>
										{key}
									</kbd>
								))}
							</dt>
							<dd className="m-0 text-soft">
								{does}
								{isSingle && !isOn ? " (off)" : null}
							</dd>
						</div>
					))}
				</dl>
				<Field className="border-t border-line pt-4">
					<div className="flex items-center justify-between gap-4">
						<FieldLabel>Shortcuts of a single key</FieldLabel>
						<Switch checked={isOn} onCheckedChange={(next) => onChange(next)}>
							<SwitchThumb />
						</Switch>
					</div>
					<FieldDescription>
						M, A, C, S and ?. Turn them off if you press them by accident, or use Voice Control.
					</FieldDescription>
				</Field>
			</DialogContent>
		</Dialog>
	);
}
