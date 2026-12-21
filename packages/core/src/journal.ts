/**
 * Records what each change set did to the database, so it can be undone.
 *
 * Callers wrap every row write in `Journal.track`. The journal stores the row
 * as it was before and after the write. Undo restores the "before" images in
 * reverse order, so it needs no knowledge of what the command meant.
 */
import type { Database } from "@anche/db";
import { schema } from "@anche/db";
import { desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Origin } from "./commands.ts";

export type JournaledTable = (typeof schema.rowChanges.tableName.enumValues)[number];

const COLUMN_NAME = /^[a-z_]+$/;
const RowImage = z.record(z.string().regex(COLUMN_NAME), z.union([z.string(), z.number(), z.null()]));
type RowImage = z.infer<typeof RowImage>;

type RowChange = { tableName: JournaledTable; rowId: string; before: RowImage | null; after: RowImage | null };

export type Journal = {
	/** Runs `write`, which must change at most the row `rowId` of `tableName`, and records the change. */
	track: (tableName: JournaledTable, rowId: string, write: () => void) => void;
};

function readRow(database: Database, tableName: JournaledTable, rowId: string): RowImage | null {
	const row = database.$client.query(`SELECT * FROM ${tableName} WHERE id = ?`).get(rowId);
	return row === null ? null : RowImage.parse(row);
}

function restoreRow(database: Database, { tableName, rowId, before, after }: RowChange): void {
	if (before === null) {
		database.$client.query(`DELETE FROM ${tableName} WHERE id = ?`).run(rowId);
		return;
	}
	const columns = Object.keys(before);
	const values = Object.values(before);
	if (after === null) {
		const placeholders = columns.map(() => "?").join(", ");
		database.$client.query(`INSERT INTO ${tableName} (${columns.join(", ")}) VALUES (${placeholders})`).run(...values);
		return;
	}
	const assignments = columns.map((column) => `${column} = ?`).join(", ");
	database.$client.query(`UPDATE ${tableName} SET ${assignments} WHERE id = ?`).run(...values, rowId);
}

/**
 * Collects the row changes of one change set. Call `save` once the work is
 * done; a change set that touched no rows is not saved.
 */
export function startJournal(database: Database): Journal & {
	save: (details: { duration?: number; origin: Origin; summary: string; now: Date }) => void;
} {
	const changes: RowChange[] = [];

	return {
		track(tableName, rowId, write) {
			const before = readRow(database, tableName, rowId);
			write();
			const after = readRow(database, tableName, rowId);
			changes.push({ tableName, rowId, before, after });
		},
		save({ duration, origin, summary, now }) {
			if (changes.length === 0) return;
			const changeSet = database
				.insert(schema.changeSets)
				.values({ duration, origin, summary, createdAt: now })
				.returning({ id: schema.changeSets.id })
				.get();
			for (let i = 0; i < changes.length; i += 100)
				database
					.insert(schema.rowChanges)
					.values(changes.slice(i, i + 100).map((change) => ({ ...change, changeSetId: changeSet.id })))
					.run();
		},
	};
}

/**
 * Reverts the most recent change set that has not been undone.
 * Returns its summary, or null when there is nothing to undo.
 */
export function undoLatestChangeSet(database: Database, now: Date): string | null {
	return database.transaction(() => {
		const changeSet = database
			.select()
			.from(schema.changeSets)
			.where(isNull(schema.changeSets.undoneAt))
			.orderBy(desc(schema.changeSets.id))
			.limit(1)
			.get();
		if (changeSet === undefined) return null;

		const changes = database
			.select()
			.from(schema.rowChanges)
			.where(eq(schema.rowChanges.changeSetId, changeSet.id))
			.orderBy(desc(schema.rowChanges.id))
			.all();
		for (const change of changes) {
			restoreRow(database, {
				tableName: change.tableName,
				rowId: change.rowId,
				before: change.before === null ? null : RowImage.parse(change.before),
				after: change.after === null ? null : RowImage.parse(change.after),
			});
		}

		database.update(schema.changeSets).set({ undoneAt: now }).where(eq(schema.changeSets.id, changeSet.id)).run();
		return changeSet.summary;
	});
}
