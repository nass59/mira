import { type ComponentProps, useState } from "react";
import type { Preferences } from "./preferences.ts";
import { Screens } from "./screens.tsx";

// Mira as it first opens, which remembers nothing after the test.
export function Mira(props: Omit<ComponentProps<typeof Screens>, "preferences" | "onRemember">) {
	const [preferences, setPreferences] = useState<Preferences>({
		screen: "home",
		project: null,
		hidden: [],
		snoozes: [],
		singleKeys: true,
	});

	return (
		<Screens
			{...props}
			preferences={preferences}
			onRemember={(change) => setPreferences({ ...preferences, ...change })}
		/>
	);
}
