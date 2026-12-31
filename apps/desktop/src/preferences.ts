import { useEffect, useState } from "react";
import { type Screen, SCREENS } from "./screen-icon.tsx";
import { readSnoozes, type Snooze, writeSnoozes } from "./snoozes.ts";

export type Preferences = {
	screen: Screen;
	// Null for all of them. One that is gone still counts once it comes back.
	project: string | null;
	// The projects you don't follow.
	hidden: string[];
	snoozes: Snooze[];
	// Whether keys such as M act by themselves.
	singleKeys: boolean;
};

const read = (): Preferences => ({
	screen: SCREENS.find((name) => name === localStorage.getItem("screen")) ?? "home",
	project: localStorage.getItem("project") || null,
	// A project's name has no line break.
	hidden: (localStorage.getItem("hidden-projects") ?? "").split("\n").filter(Boolean),
	snoozes: readSnoozes(localStorage.getItem("snoozes") ?? ""),
	singleKeys: localStorage.getItem("single-keys") !== "off",
});

// Where you left Mira, remembered on this Mac. Never put what the factory or GitHub says here, except what a
// snoozed thing asked (ADR-0021). `Panes` remembers the list's size by itself, `reading-marks.ts` the commits you read,
// and the shell the window's size.
export function usePreferences() {
	const [preferences, setPreferences] = useState(read);

	useEffect(() => {
		localStorage.setItem("screen", preferences.screen);
		localStorage.setItem("project", preferences.project ?? "");
		localStorage.setItem("hidden-projects", preferences.hidden.join("\n"));
		localStorage.setItem("snoozes", writeSnoozes(preferences.snoozes));
		localStorage.setItem("single-keys", preferences.singleKeys ? "on" : "off");
	}, [preferences]);

	// Two changes at once must not undo each other, or a snooze that ended comes back.
	const remember = (change: Partial<Preferences>) =>
		setPreferences((before) => ({ ...before, ...change }));

	return [preferences, remember] as const;
}
