import { useEffect, useState } from "react";
import type { CoreStatus } from "./core-connection.ts";
import { runCore } from "./run-core.ts";

const LABELS: Record<CoreStatus, string> = {
	connecting: "Starting the core…",
	connected: "Core connected",
	disconnected: "Core disconnected",
};

export function App() {
	const [status, setStatus] = useState<CoreStatus>("connecting");

	useEffect(() => runCore(setStatus), []);

	return (
		<main className="app">
			<h1>Mira</h1>
			<p className="core-status" role="status" data-status={status}>
				{LABELS[status]}
			</p>
		</main>
	);
}
