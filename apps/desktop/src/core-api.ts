import {
	type Snapshot,
	snapshotSchema,
	type TaskDetail,
	taskDetailSchema,
} from "@mira/contract/api";
import type { Handshake } from "@mira/contract/handshake";

// Parsed on arrival: the core is another process (ADR-0012).
export async function fetchSnapshot(core: Handshake): Promise<Snapshot> {
	return snapshotSchema.parse(await get(core, "/tasks"));
}

export async function fetchDetail(core: Handshake, id: string): Promise<TaskDetail> {
	return taskDetailSchema.parse(await get(core, `/tasks/${id}`));
}

async function get({ port, token }: Handshake, path: string): Promise<unknown> {
	const response = await fetch(`http://127.0.0.1:${port}${path}`, {
		headers: { authorization: `Bearer ${token}` },
	});

	if (!response.ok) {
		throw new Error(`The core answered ${response.status}`);
	}

	return response.json();
}
