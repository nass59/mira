import {
	type Changes,
	changesSchema,
	type Previews,
	previewsSchema,
	type Snapshot,
	snapshotSchema,
	type TryDetail,
	tryDetailSchema,
} from "@mira/contract/api";
import { type Log, logSchema } from "@mira/contract/factory-log";
import type { Handshake } from "@mira/contract/handshake";

// Parsed on arrival: the core is another process (ADR-0012).
export async function fetchSnapshot(core: Handshake): Promise<Snapshot> {
	return snapshotSchema.parse(await get(core, "/tries"));
}

export async function fetchDetail(core: Handshake, id: string): Promise<TryDetail> {
	return tryDetailSchema.parse(await get(core, `/tries/${id}`));
}

export async function fetchChanges(
	core: Handshake,
	project: string,
	pullRequest: number,
): Promise<Changes> {
	return changesSchema.parse(await get(core, `/changes/${project}/${pullRequest}`));
}

export async function fetchPreviews(
	core: Handshake,
	project: string,
	pullRequest: number,
): Promise<Previews> {
	return previewsSchema.parse(await get(core, `/previews/${project}/${pullRequest}`));
}

export async function fetchRecent(core: Handshake): Promise<Log[]> {
	return logSchema.array().parse(await get(core, "/recent"));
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
