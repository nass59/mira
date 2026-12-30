import {
	type About,
	aboutSchema,
	type Answer,
	type Changes,
	changesSchema,
	type Checks,
	checksSchema,
	type Closed,
	closedSchema,
	descriptionSchema,
	fileTextSchema,
	type Icon,
	iconSchema,
	type Merge,
	type Merged,
	mergedSchema,
	type MergeOffer,
	mergeOfferSchema,
	type Previews,
	previewsSchema,
	type Queued,
	queuedSchema,
	type Reviews,
	reviewsSchema,
	type Sent,
	sentSchema,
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

export async function fetchAbout(core: Handshake, project: string): Promise<About> {
	return aboutSchema.parse(await get(core, `/projects/${project}`));
}

export async function fetchIcon(core: Handshake, project: string): Promise<Icon> {
	return iconSchema.parse(await get(core, `/icons/${project}`));
}

export async function fetchChanges(
	core: Handshake,
	project: string,
	pullRequest: number,
	// The commit you last read.
	since: string | null,
): Promise<Changes> {
	const query = since === null ? "" : `?since=${since}`;

	return changesSchema.parse(await get(core, `/changes/${project}/${pullRequest}${query}`));
}

export async function fetchPreviews(
	core: Handshake,
	project: string,
	pullRequest: number,
): Promise<Previews> {
	return previewsSchema.parse(await get(core, `/previews/${project}/${pullRequest}`));
}

export async function fetchChecks(
	core: Handshake,
	project: string,
	pullRequest: number,
): Promise<Checks> {
	return checksSchema.parse(await get(core, `/checks/${project}/${pullRequest}`));
}

export async function fetchReviews(
	core: Handshake,
	project: string,
	pullRequest: number,
): Promise<Reviews> {
	return reviewsSchema.parse(await get(core, `/reviews/${project}/${pullRequest}`));
}

export async function fetchDescription(
	core: Handshake,
	project: string,
	pullRequest: number,
): Promise<string> {
	return descriptionSchema.parse(await get(core, `/descriptions/${project}/${pullRequest}`));
}

export async function fetchFile(
	core: Handshake,
	project: string,
	contentId: string,
): Promise<string> {
	return fileTextSchema.parse(await get(core, `/files/${project}/${contentId}`));
}

export async function fetchMergeOffer(
	core: Handshake,
	project: string,
	pullRequest: number,
): Promise<MergeOffer> {
	return mergeOfferSchema.parse(await get(core, `/merges/${project}/${pullRequest}`));
}

export async function fetchRecent(core: Handshake): Promise<Log[]> {
	return logSchema.array().parse(await get(core, "/recent"));
}

// Comments on the issue, and lets the factory start it again.
export async function sendAnswer(
	core: Handshake,
	project: string,
	issue: string,
	answer: Answer,
): Promise<Sent> {
	const init = { method: "POST", body: JSON.stringify(answer) };

	return sentSchema.parse(await get(core, `/answers/${project}/${issue}`, init));
}

// Comments on the pull request, which starts a change round.
export async function sendRevision(
	core: Handshake,
	project: string,
	pullRequest: number,
	request: Answer,
): Promise<Sent> {
	const init = { method: "POST", body: JSON.stringify(request) };

	return sentSchema.parse(await get(core, `/revisions/${project}/${pullRequest}`, init));
}

export async function sendMerge(
	core: Handshake,
	project: string,
	pullRequest: number,
	merge: Merge,
): Promise<Merged> {
	const init = { method: "POST", body: JSON.stringify(merge) };

	return mergedSchema.parse(await get(core, `/merges/${project}/${pullRequest}`, init));
}

// Closes the pull request without merging it.
export async function sendClose(
	core: Handshake,
	project: string,
	pullRequest: number,
): Promise<Closed> {
	return closedSchema.parse(
		await get(core, `/closes/${project}/${pullRequest}`, { method: "POST" }),
	);
}

// Adds the labels that start a task.
export async function sendToQueue(
	core: Handshake,
	project: string,
	issue: string,
): Promise<Queued> {
	return queuedSchema.parse(await get(core, `/queue/${project}/${issue}`, { method: "POST" }));
}

async function get(
	{ port, token }: Handshake,
	path: string,
	init: RequestInit = {},
): Promise<unknown> {
	const response = await fetch(`http://127.0.0.1:${port}${path}`, {
		...init,
		headers: { authorization: `Bearer ${token}` },
	});

	if (!response.ok) {
		throw new Error(`The core answered ${response.status}`);
	}

	return response.json();
}
