import type { Handshake } from "@mira/contract/handshake";

// "stopped" is for good: starting the core again did not help.
export type CoreStatus = "connecting" | "connected" | "disconnected" | "stopped";

type Watcher = {
	onStatus: (status: CoreStatus) => void;
	// Called when the stream opens or reopens, and after each change in the factory's logs.
	onChange: () => void;
};

type OpenEventSource = (url: string) => EventSource;

// Returns a function that stops watching. The token goes in the query: EventSource sends no headers.
export function watchCore(
	{ port, token }: Handshake,
	{ onStatus, onChange }: Watcher,
	open: OpenEventSource = (url) => new EventSource(url),
): () => void {
	const source = open(`http://127.0.0.1:${port}/events?token=${encodeURIComponent(token)}`);

	source.addEventListener("ready", () => {
		onStatus("connected");
		onChange();
	});
	source.addEventListener("changed", onChange);
	// EventSource retries by itself, so a break while the core lives heals. A core that ended is run-core's to report.
	source.addEventListener("error", () => onStatus("disconnected"));

	return () => source.close();
}
