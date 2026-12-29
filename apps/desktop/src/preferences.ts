import { useState } from "react";
import { type Screen, SCREENS } from "./screen-icon.tsx";

export type Preferences = {
	screen: Screen;
	// Null for all of them. One that is gone still counts once it comes back.
	project: string | null;
	// The projects you don't follow.
	hidden: string[];
};

const read = (): Preferences => ({
	screen: SCREENS.find((name) => name === localStorage.getItem("screen")) ?? "home",
	project: localStorage.getItem("project") || null,
	// A project's name has no line break.
	hidden: (localStorage.getItem("hidden-projects") ?? "").split("\n").filter(Boolean),
});

// Where you left Mira, remembered on this Mac. Never put what the factory or GitHub says here (ADR-0021). `Panes`
// remembers the list's size by itself, `reading-marks.ts` the commits you read, and the shell the window's size.
export function usePreferences() {
	const [preferences, setPreferences] = useState(read);

	function remember(change: Partial<Preferences>) {
		const next = { ...preferences, ...change };

		localStorage.setItem("screen", next.screen);
		localStorage.setItem("project", next.project ?? "");
		localStorage.setItem("hidden-projects", next.hidden.join("\n"));
		setPreferences(next);
	}

	return [preferences, remember] as const;
}
