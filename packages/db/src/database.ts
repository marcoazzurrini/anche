import { Database as SqliteDatabase } from "bun:sqlite";
import { resolve } from "node:path";
import { type BunSQLiteDatabase, drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import * as schema from "./schema.ts";

const MIGRATIONS_FOLDER = resolve(import.meta.dir, "../migrations");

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

	const database = drizzle(client, { schema });
	migrate(database, { migrationsFolder: MIGRATIONS_FOLDER });
	return database;
}
