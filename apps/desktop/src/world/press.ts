import type { KeyboardEvent } from "react";

// Makes a drawn thing a button, which SVG has none of.
export const press = (act: () => void) => ({
	role: "button",
	tabIndex: 0,
	onClick: act,
	onKeyDown: (event: KeyboardEvent) => {
		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			act();
		}
	},
});
