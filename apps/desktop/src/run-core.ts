import { parseHandshake } from "@mira/contract/handshake";
import { Command, type Child } from "@tauri-apps/plugin-shell";
import { type CoreStatus, watchCore } from "./core-connection.ts";

// Starts the core with Bun (ADR-0008) and reports its status. Returns a function that stops it.
export function runCore(onStatus: (status: CoreStatus) => void): () => void {
	let stopped = false;
	let child: Child | undefined;
	let stopWatching = () => {};

	const command = Command.create("core-dev", ["run", __CORE_ENTRY__, "--exit-with-stdin"]);

	command.stdout.on("data", (line) => {
		const handshake = parseHandshake(line.trim());

		if (handshake !== undefined && !stopped) {
			stopWatching = watchCore(handshake, onStatus);
		}
	});
	command.on("close", () => {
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
