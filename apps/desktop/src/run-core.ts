import { type Handshake, parseHandshake } from "@mira/contract/handshake";
import { Command, type Child } from "@tauri-apps/plugin-shell";
import type { Snapshot } from "@mira/contract/api";
import { fetchSnapshot } from "./core-api.ts";
import { type CoreStatus, watchCore } from "./core-connection.ts";

// Starts the core with Bun (ADR-0008), reports its status and hands over each new snapshot.
// Returns a function that stops it.
export function runCore(
	onStatus: (status: CoreStatus) => void,
	onSnapshot: (snapshot: Snapshot) => void,
): () => void {
	let stopped = false;
	let child: Child | undefined;
	let stopWatching = () => {};

	let latest = 0;

	function refetch(handshake: Handshake) {
		// Refetches can finish out of order; only the newest one may update the screen.
		const call = ++latest;

		fetchSnapshot(handshake).then(
			(snapshot) => {
				if (call === latest && !stopped) {
					onSnapshot(snapshot);
				}
			},
			(error: unknown) => {
				console.error(error);

				if (!stopped) {
					onStatus("disconnected");
				}
			},
		);
	}

	const command = Command.create("core-dev", ["run", __CORE_ENTRY__, "--exit-with-stdin"]);

	command.stdout.on("data", (line) => {
		const handshake = parseHandshake(line.trim());

		if (handshake !== undefined && !stopped) {
			stopWatching = watchCore(handshake, { onStatus, onChange: () => refetch(handshake) });
		}
	});
	command.on("close", () => {
		stopWatching();

		if (!stopped) {
			onStatus("disconnected");
		}
	});
	command.spawn().then(
		(spawned) => {
			child = spawned;

			if (stopped) {
				void spawned.kill();
			}
		},
		() => onStatus("disconnected"),
	);

	return () => {
		stopped = true;
		stopWatching();
		void child?.kill();
	};
}
