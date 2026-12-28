import type { ReactNode } from "react";

export type Screen = "home" | "world" | "history";

export const SCREENS = ["home", "world", "history"] as const satisfies Screen[];

export const SCREEN_NAMES: Record<Screen, string> = {
	home: "Home",
	world: "World",
	history: "History",
};

const ICONS: Record<Screen, ReactNode> = {
	home: (
		<path d="M8 1.6 1.8 6.7v6.2c0 .8.6 1.4 1.4 1.4h2.9v-3.8h3.8v3.8h2.9c.8 0 1.4-.6 1.4-1.4V6.7z" />
	),
	world: (
		<>
			<path d="M8 1.3 14.3 4.7 8 8.1 1.7 4.7z" />
			<path d="M1.5 6 7.4 9.2v5.5L1.5 11.5z" opacity=".75" />
			<path d="M14.5 6 8.6 9.2v5.5l5.9-3.2z" opacity=".5" />
		</>
	),
	history: (
		<path
			d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM7.2 4.5h1.6v3.2l2.2 1.5-.9 1.3-2.9-2z"
			fillRule="evenodd"
		/>
	),
};

export function ScreenIcon({ of }: { of: Screen }) {
	return (
		<svg viewBox="0 0 16 16" className="size-4 flex-none fill-current" aria-hidden="true">
			{ICONS[of]}
		</svg>
	);
}
