import type { Handshake } from "@mira/contract/handshake";

export type CoreStatus = "connecting" | "connected" | "disconnected";

type OpenEventSource = (url: string) => EventSource;

// Returns a function that stops watching. The token goes in the query: EventSource sends no headers.
export function watchCore(
	handshake: Handshake,
	onStatus: (status: CoreStatus) => void,
	open: OpenEventSource = (url) => new EventSource(url),
): () => void {
	const source = open(
		`http://127.0.0.1:${handshake.port}/events?token=${encodeURIComponent(handshake.token)}`,
	);

	source.addEventListener("ready", () => onStatus("connected"));
	// The core gets a new port and token on each launch, so retrying this URL could never succeed.
	source.addEventListener("error", () => {
		source.close();
		onStatus("disconnected");
	});

	return () => source.close();
}
