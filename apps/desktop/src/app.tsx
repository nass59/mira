import type { Snapshot } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { useEffect, useState } from "react";
import { type Announced, createAlerts, onAlertClick } from "./alerts.ts";
import type { CoreStatus } from "./core-connection.ts";
import { hideOnClose } from "./hide-on-close.ts";
import { usePreferences } from "./preferences.ts";
import { forgetClosed } from "./reading-marks.ts";
import { runCore } from "./run-core.ts";
import { Screens } from "./screens.tsx";
import { createStuckAlerts } from "./stuck.ts";

export function App() {
	const [status, setStatus] = useState<CoreStatus>("connecting");
	const [snapshot, setSnapshot] = useState<Snapshot>();
	const [core, setCore] = useState<Handshake>();
	const [alert] = useState(() => createAlerts());
	const [alertIfStuck] = useState(() => createStuckAlerts());
	const [clicked, setClicked] = useState<Announced>();
	const [preferences, remember] = usePreferences();
	const { hidden } = preferences;
	const now = useNow();

	useEffect(() => {
		hideOnClose().catch(console.error);
		onAlertClick(setClicked).catch(console.error);
	}, []);

	useEffect(() => runCore(setCore, setStatus, setSnapshot), []);

	useEffect(() => {
		if (snapshot !== undefined) {
			alert(snapshot.tries, snapshot.github.unanswered, snapshot.outside, hidden);
		}
	}, [alert, snapshot, hidden]);

	useEffect(() => {
		if (snapshot !== undefined) {
			forgetClosed(snapshot);
		}
	}, [snapshot]);

	useEffect(() => {
		// Without the core, an old snapshot would make every agent look silent.
		if (snapshot !== undefined && status === "connected") {
			alertIfStuck(snapshot, hidden, now);
		}
	}, [alertIfStuck, snapshot, status, hidden, now]);

	return (
		<Screens
			core={core}
			status={status}
			snapshot={snapshot}
			now={now}
			clicked={clicked}
			preferences={preferences}
			onRemember={remember}
		/>
	);
}

// Ages and "today" move even when the logs don't.
function useNow(): number {
	const [now, setNow] = useState(Date.now);

	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 1_000);

		return () => clearInterval(timer);
	}, []);

	return now;
}
