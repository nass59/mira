import type { Snapshot } from "@mira/contract/api";
import { useEffect, useState } from "react";
import type { CoreStatus } from "./core-connection.ts";
import { Now } from "./now.tsx";
import { runCore } from "./run-core.ts";

export function App() {
	const [status, setStatus] = useState<CoreStatus>("connecting");
	const [snapshot, setSnapshot] = useState<Snapshot>();
	const now = useNow();

	useEffect(() => runCore(setStatus, setSnapshot), []);

	return <Now status={status} snapshot={snapshot} now={now} />;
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
