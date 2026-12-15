import type { Feature, RequestFeatureRequest } from "@mira/contract/api";
import { eventSchema, type MiraEvent } from "@mira/contract/events";
import { configure, firstRow, type SqliteDb, transaction } from "./sqlite.ts";
import { uuidv7 } from "./uuid.ts";

type Unsaved<E> = E extends MiraEvent ? Omit<E, "id" | "seq" | "version" | "occurredAt"> : never;

export type NewEvent = Unsaved<MiraEvent>;

export type ProjectLog = {
	append(event: NewEvent): MiraEvent;
	requestFeature(request: RequestFeatureRequest): MiraEvent;
	// Events with a seq above `afterSeq`, oldest first.
	read(afterSeq: number): MiraEvent[];
	head(): number;
	features(): Feature[];
	// Called after each append commits. Returns a function that unsubscribes.
	subscribe(listener: (event: MiraEvent) => void): () => void;
};

type EventRow = {
	seq: number;
	id: string;
	type: string;
	version: number;
	occurred_at: string;
	actor_kind: string;
	actor_role: string | null;
	run_id: string | null;
	feature_id: string | null;
	causation_id: string | null;
	payload: string;
};

// Projections share the file with the events, so one transaction updates both (design doc, Data model).
const SCHEMA = `
	CREATE TABLE IF NOT EXISTS events (
		seq INTEGER PRIMARY KEY,
		id TEXT NOT NULL UNIQUE,
		type TEXT NOT NULL,
		version INTEGER NOT NULL,
		occurred_at TEXT NOT NULL,
		actor_kind TEXT NOT NULL,
		actor_role TEXT,
		run_id TEXT,
		feature_id TEXT,
		causation_id TEXT,
		payload TEXT NOT NULL
	);
	CREATE INDEX IF NOT EXISTS events_by_feature ON events (feature_id, seq);
	CREATE TABLE IF NOT EXISTS features (
		id TEXT PRIMARY KEY,
		seq INTEGER NOT NULL,
		title TEXT NOT NULL,
		description TEXT NOT NULL,
		state TEXT NOT NULL,
		requested_at TEXT NOT NULL
	);
`;

export function openProjectLog(db: SqliteDb): ProjectLog {
	const listeners = new Set<(event: MiraEvent) => void>();

	configure(db);
	db.exec(SCHEMA);
	// Projections are never trusted across launches: rebuild them from the log.
	transaction(db, () => {
		db.exec("DELETE FROM features");

		for (const event of read(0)) {
			project(db, event);
		}
	});

	function read(afterSeq: number): MiraEvent[] {
		const rows = db.prepare("SELECT * FROM events WHERE seq > ? ORDER BY seq").all(afterSeq);

		return (rows as EventRow[]).map(fromRow);
	}

	function head(): number {
		return (
			firstRow<{ head: number }>(db, "SELECT coalesce(max(seq), 0) AS head FROM events")?.head ?? 0
		);
	}

	function append(input: NewEvent): MiraEvent {
		const event = transaction(db, () => {
			const saved = eventSchema.parse({
				...input,
				id: uuidv7(),
				seq: head() + 1,
				version: 1,
				occurredAt: new Date().toISOString(),
			});

			insert(db, saved);
			project(db, saved);

			return saved;
		});

		for (const listener of listeners) {
			listener(event);
		}

		return event;
	}

	return {
		append,
		read,
		head,
		requestFeature: (payload) =>
			append({
				type: "feature.requested",
				actor: { kind: "user" },
				featureId: uuidv7(),
				causationId: null,
				payload,
			}),
		features: () =>
			db
				.prepare(
					"SELECT id, title, description, state, requested_at AS requestedAt FROM features ORDER BY seq DESC",
				)
				.all() as Feature[],
		subscribe(listener) {
			listeners.add(listener);

			return () => listeners.delete(listener);
		},
	};
}

function insert(db: SqliteDb, event: MiraEvent): void {
	const { actor } = event;

	db.prepare(
		`INSERT INTO events (seq, id, type, version, occurred_at, actor_kind, actor_role, run_id,
			feature_id, causation_id, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
	).run(
		event.seq,
		event.id,
		event.type,
		event.version,
		event.occurredAt,
		actor.kind,
		actor.kind === "agent" ? actor.role : null,
		actor.kind === "agent" ? actor.runId : null,
		event.featureId,
		event.causationId,
		JSON.stringify(event.payload),
	);
}

function project(db: SqliteDb, event: MiraEvent): void {
	switch (event.type) {
		case "feature.requested":
			db.prepare(
				"INSERT INTO features (id, seq, title, description, state, requested_at) VALUES (?, ?, ?, ?, 'requested', ?)",
			).run(
				event.featureId ?? event.id,
				event.seq,
				event.payload.title,
				event.payload.description,
				event.occurredAt,
			);
			break;
		case "project.added":
			break;
	}
}

// Stored events are a trust boundary too: parse them on the way out (ADR-0011).
function fromRow(row: EventRow): MiraEvent {
	const actor =
		row.actor_kind === "agent"
			? { kind: "agent", role: row.actor_role, runId: row.run_id }
			: { kind: row.actor_kind };

	return eventSchema.parse({
		id: row.id,
		seq: row.seq,
		type: row.type,
		version: row.version,
		occurredAt: row.occurred_at,
		actor,
		featureId: row.feature_id,
		causationId: row.causation_id,
		payload: JSON.parse(row.payload),
	});
}
