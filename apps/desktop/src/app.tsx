import type { Handshake } from "@mira/contract/handshake";
import { useEffect, useMemo, useState } from "react";
import { coreApi } from "./core-api.ts";
import type { CoreStatus } from "./core-connection.ts";
import { runCore } from "./run-core.ts";
import { Workspace } from "./workspace.tsx";

const LABELS: Record<CoreStatus, string> = {
	connecting: "Starting the core…",
	connected: "Core connected",
	disconnected: "Core disconnected",
};

export function App() {
	const [status, setStatus] = useState<CoreStatus>("connecting");
	const [handshake, setHandshake] = useState<Handshake>();
	const api = useMemo(
		() => (handshake === undefined ? undefined : coreApi(handshake)),
		[handshake],
	);

	useEffect(() => runCore(setStatus, setHandshake), []);

	return (
		<main className="app">
			<header className="app-header">
				<h1>Mira</h1>
				<p className="core-status" role="status" data-status={status}>
					{LABELS[status]}
				</p>
			</header>
			{api === undefined || status !== "connected" ? null : <Workspace api={api} />}
		</main>
	);
}
