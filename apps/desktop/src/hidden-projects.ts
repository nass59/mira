import { useState } from "react";

const KEY = "hidden-projects";

// A project's name has no line break, so there is nothing to parse that could fail.
const read = () => (localStorage.getItem(KEY) ?? "").split("\n").filter(Boolean);

// The projects you don't follow, remembered on this Mac. One that left by itself is still hidden when it comes back.
export function useHiddenProjects() {
	const [hidden, setHidden] = useState(read);

	function change(next: string[]) {
		localStorage.setItem(KEY, next.join("\n"));
		setHidden(next);
	}

	return [hidden, change] as const;
}
