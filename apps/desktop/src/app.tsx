import type { Snapshot } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";
import { useEffect, useEffectEvent, useState } from "react";
import { type Announced, createAlerts, onAlertClick } from "./alerts.ts";
import type { CoreStatus } from "./core-connection.ts";
import { hideOnClose } from "./hide-on-close.ts";
import { useOpening } from "./opening.tsx";
import { usePreferences } from "./preferences.ts";
import { forgetClosed } from "./reading-marks.ts";
import { runCore } from "./run-core.ts";
import { Screens } from "./screens.tsx";
import { asleepOf, isOver, settle } from "./snoozes.ts";
import { createStuckAlerts } from "./stuck.ts";

export function App() {
	const [status, setStatus] = useState<CoreStatus>("connecting");
	const [snapshot, setSnapshot] = useState<Snapshot>();
	const [core, setCore] = useState<Handshake>();
	const [alert] = useState(() => createAlerts());
	const [alertIfStuck] = useState(() => createStuckAlerts());
	const [clicked, setClicked] = useState<Announced>();
	const [preferences, remember] = usePreferences();
	const { hidden, snoozes } = preferences;
	const now = useNow();
	const isOpening = useOpening(snapshot);
	const overCount = snoozes.filter((snooze) => isOver(snooze, now)).length;

	const alertAll = useEffectEvent((latest: Snapshot) => {
		const { tries, github, outside } = latest;
		const { kept, woken } = settle(snoozes, latest, now);

		alert(tries, github.unanswered, outside, hidden, { asleep: asleepOf(kept, now), woken });

		if (kept.length < snoozes.length) {
			remember({ snoozes: kept });
		}
	});

	useEffect(() => {
		hideOnClose().catch(console.error);
		onAlertClick(setClicked).catch(console.error);
	}, []);

	useEffect(() => runCore(setCore, setStatus, setSnapshot), []);

	useEffect(() => {
		if (snapshot !== undefined) {
			alertAll(snapshot);
		}
	}, [snapshot, hidden, snoozes, overCount]);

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
			isOpening={isOpening}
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
