// The driver port of ADR-0010: the methods `bun:sqlite` and `node:sqlite` share, so either
// database object fits as is. Keep the SQL plain, with positional parameters only.
// No `get`: on no row, Bun returns null and Node undefined. Use `firstRow`.
type Param = string | number | null;

export type SqliteDb = {
	exec(sql: string): unknown;
	prepare(sql: string): {
		run(...params: Param[]): unknown;
		all(...params: Param[]): unknown[];
	};
};

export type OpenDb = (path: string) => SqliteDb;

export function configure(db: SqliteDb): void {
	db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;");
}

export function firstRow<T>(db: SqliteDb, sql: string, ...params: Param[]): T | undefined {
	return db.prepare(sql).all(...params)[0] as T | undefined;
}

export function transaction<T>(db: SqliteDb, work: () => T): T {
	db.exec("BEGIN IMMEDIATE");

	try {
		const result = work();

		db.exec("COMMIT");

		return result;
	} catch (error) {
		db.exec("ROLLBACK");
		throw error;
	}
}
