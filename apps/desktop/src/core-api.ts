import { type Snapshot, snapshotSchema } from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";

// Parsed on arrival: the core is another process (ADR-0012).
export async function fetchSnapshot({ port, token }: Handshake): Promise<Snapshot> {
	const response = await fetch(`http://127.0.0.1:${port}/tasks`, {
		headers: { authorization: `Bearer ${token}` },
	});

	if (!response.ok) {
		throw new Error(`The core answered ${response.status}`);
	}

	return snapshotSchema.parse(await response.json());
}
