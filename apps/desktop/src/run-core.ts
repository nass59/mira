import { type Handshake, parseHandshake } from "@mira/contract/handshake";
import type { Snapshot } from "@mira/contract/api";
import { fetchSnapshot } from "./core-api.ts";
import { type CoreStatus, watchCore } from "./core-connection.ts";
import { type Launch, launchCore } from "./launch-core.ts";

// Mira can run for days, so a core that stops now and then is started again. One that keeps stopping is not.
const MAX_RESTARTS = 3;
const HOUR = 3_600_000;

// Starts the core, and again when it stops, says how to reach it, reports its status and hands over each new snapshot.
// Returns a function that stops it.
export function runCore(
	onStart: (core: Handshake) => void,
	onStatus: (status: CoreStatus) => void,
	onSnapshot: (snapshot: Snapshot) => void,
	launch: Launch = launchCore,
	now: () => number = Date.now,
): () => void {
	let stopped = false;
	let restarts: number[] = [];
	let core: Awaited<ReturnType<Launch>> | undefined;
	let stopWatching = () => {};

	let latest = 0;

	function refetch(handshake: Handshake) {
		// Refetches can finish out of order; only the newest one may update the screen.
		const call = ++latest;

		fetchSnapshot(handshake).then(
			(snapshot) => {
				if (call === latest && !stopped) {
					// It may have failed the time before, while the stream stayed open.
					onStatus("connected");
					onSnapshot(snapshot);
				}
			},
			(error: unknown) => {
				console.error(error);

				if (call === latest && !stopped) {
					onStatus("disconnected");
				}
			},
		);
	}

	function readLine(line: string) {
		const handshake = parseHandshake(line);

		if (handshake !== undefined && !stopped) {
			onStart(handshake);
			stopWatching = watchCore(handshake, { onStatus, onChange: () => refetch(handshake) });
		}
	}

	function restart() {
		stopWatching();
		// What the core that ended still answers says nothing about the next one.
		latest += 1;

		if (stopped) {
			return;
		}

		const at = now();
		restarts = restarts.filter((earlier) => at - earlier < HOUR);

		if (restarts.length === MAX_RESTARTS) {
			onStatus("stopped");

			return;
		}

		restarts.push(at);
		onStatus("disconnected");
		start();
	}

	function start() {
		launch(readLine, restart).then((launched) => {
			core = launched;

			if (stopped) {
				void launched.kill();
			}
		}, restart);
	}

	start();

	return () => {
		stopped = true;
		stopWatching();
		void core?.kill();
	};
}
