import type { TryState } from "@mira/contract/api";
import type { ReactNode } from "react";
import { type Tone, TONES } from "./tones.ts";

// A labelled issue has no try yet, so no state of its own, and costs and results have none.
export type Icon = TryState | "queued" | "costs" | "results";

const RING = <circle cx="8" cy="8" r="5.8" />;

const CROSS = (
	<>
		{RING}
		<path d="m6 6 4 4m0-4-4 4" />
	</>
);

const ICONS: Record<Icon, ReactNode> = {
	working: (
		<>
			{RING}
			<path d="M8 4.6a3.4 3.4 0 0 1 0 6.8z" fill="currentColor" />
		</>
	),
	paused: (
		<>
			{RING}
			<path d="M6.5 6v4M9.5 6v4" />
		</>
	),
	interrupted: <path d="M8 2.2a5.8 5.8 0 1 1-5.2 3.3M6.5 6v4M9.5 6v4" />,
	ci: <circle cx="8" cy="8" r="5.8" strokeDasharray="2.6 2" />,
	ci_failed: CROSS,
	conflict: (
		<>
			{RING}
			<path d="m6 5 2.4 3L6 11M10 5 7.6 8l2.4 3" />
		</>
	),
	changes_requested: <path d="M10.6 2.9 13.1 5.4 5.6 12.9 2.5 13.5l.6-3.1zM9 4.5 11.5 7" />,
	review: (
		<>
			<circle cx="4" cy="4" r="1.8" />
			<circle cx="4" cy="12" r="1.8" />
			<circle cx="12" cy="12" r="1.8" />
			<path d="M4 5.8v4.4M12 10.2V6.5A2.5 2.5 0 0 0 9.5 4H8m1.6-1.9L7.7 4l1.9 1.9" />
		</>
	),
	done: (
		<>
			{RING}
			<path d="m5.5 8.2 1.7 1.7 3.4-3.7" />
		</>
	),
	needs_info: (
		<>
			{RING}
			<path d="M6.3 6.4a1.75 1.75 0 1 1 2.5 1.6c-.6.3-.8.6-.8 1.2M8 11.2v.1" />
		</>
	),
	split: <path d="M8 13.8V9.6L3.6 5.2M8 9.6l4.4-4.4M3.6 8.4V5.2h3.2M9.2 5.2h3.2v3.2" />,
	handed_back: <path d="M6 3.5 2.5 7 6 10.5M2.8 7h6.7a3.5 3.5 0 0 1 0 7H8" />,
	failed: (
		<>
			{RING}
			<path d="M8 4.8v3.8M8 11.1v.1" />
		</>
	),
	stopped: (
		<>
			{RING}
			<path d="M6.2 6.2h3.6v3.6H6.2z" />
		</>
	),
	merged: (
		<>
			<circle cx="4.5" cy="3.8" r="1.8" />
			<circle cx="4.5" cy="12.2" r="1.8" />
			<circle cx="11.8" cy="8.5" r="1.8" />
			<path d="M4.5 5.6v4.8M4.6 5.6c.3 2 2 2.9 5.4 2.9" />
		</>
	),
	closed: CROSS,
	queued: RING,
	costs: <path d="M3 13.5V9M8 13.5v-11M13 13.5V6" />,
	results: <path d="m2 11.5 4-4 2.8 2.8L14 5M10.3 4.8H14v3.7" />,
};

type Props = { of: Icon; tone?: Tone | undefined; isSolid?: boolean };

// Solid for what waits for you, and only for that.
export function StateIcon({ of, tone, isSolid = false }: Props) {
	return (
		<span
			className={`grid size-6.5 flex-none place-items-center rounded-sm ${isSolid ? "row-span-2 row-start-1 bg-you text-on-you" : `bg-hover group-aria-[current]:bg-page ${tone === undefined ? "text-soft" : TONES[tone]}`}`}
			data-solid={isSolid}
			aria-hidden="true"
		>
			<Glyph of={of} />
		</span>
	);
}

export function Glyph({ of }: { of: Icon }) {
	return (
		<svg
			viewBox="0 0 16 16"
			className="size-4 flex-none fill-none stroke-current stroke-[1.6] [stroke-linecap:round] [stroke-linejoin:round]"
			aria-hidden="true"
		>
			{ICONS[of]}
		</svg>
	);
}
