import { Database as SqliteDatabase } from "bun:sqlite";
import { type BunSQLiteDatabase, drizzle } from "drizzle-orm/bun-sqlite";
import { migrations } from "./migrations.generated.ts";
import * as schema from "./schema.ts";

const STATEMENT_SEPARATOR = "--> statement-breakpoint";

/**
 * Applies the migrations that this database has not run yet, each in its own
 * transaction. Applied migrations are remembered by tag.
 */
function migrate(client: SqliteDatabase): void {
	client.run("CREATE TABLE IF NOT EXISTS applied_migrations (tag TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)");
	const isApplied = client.query("SELECT 1 FROM applied_migrations WHERE tag = ?");
	const markApplied = client.query("INSERT INTO applied_migrations (tag, applied_at) VALUES (?, ?)");

	for (const { tag, sql } of migrations) {
		if (isApplied.get(tag) !== null) continue;
		client.transaction(() => {
			for (const statement of sql.split(STATEMENT_SEPARATOR)) {
				client.run(statement);
			}
			markApplied.run(tag, Date.now());
		})();
	}
}

/** Use this as the path to get a private database that lives only in memory. */
export const IN_MEMORY = ":memory:";

export type Database = BunSQLiteDatabase<typeof schema> & { $client: SqliteDatabase };

/**
 * Opens the database file at `path`, creating it when it does not exist, and
 * brings its tables up to date. The returned database is ready to use.
 */
export function openDatabase(path: string): Database {
	const client = new SqliteDatabase(path, { create: true, strict: true });
	// Write-ahead logging lets the interface read while a write is in progress.
	client.run("PRAGMA journal_mode = WAL");
	client.run("PRAGMA foreign_keys = ON");

	migrate(client);
	return drizzle(client, { schema });
}
