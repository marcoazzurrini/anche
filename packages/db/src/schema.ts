/**
 * The tables of the Anche database.
 *
 * Only `@anche/core` reads and writes these tables. Every other package goes
 * through the commands and queries that core exposes.
 *
 * After changing this file, run `bun run --filter @anche/db generate` to
 * create the migration.
 */
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/** Milliseconds since the Unix epoch. */
const timestamp = (name: string) => integer(name, { mode: "timestamp_ms" });

export const decks = sqliteTable("decks", {
	parentId: text("parent_id"),
	id: text("id").primaryKey(),
	name: text("name").notNull(),
	createdAt: timestamp("created_at").notNull(),
});

/**
 * What the user wrote. One note produces one or more cards: a basic note
 * produces one, and a cloze note produces one per numbered deletion.
 */
export const notes = sqliteTable(
	"notes",
	{
		tags: text("tags").notNull().default(""),
		id: text("id").primaryKey(),
		deckId: text("deck_id")
			.notNull()
			.references(() => decks.id),
		/** The note content as JSON. Core owns its shape and parses it on read. */
		content: text("content", { mode: "json" }).$type<unknown>().notNull(),
		createdAt: timestamp("created_at").notNull(),
		updatedAt: timestamp("updated_at").notNull(),
	},
	(table) => [index("notes_deck_id").on(table.deckId)],
);

/** One question that the user reviews. Its text is derived from the note. */
export const cards = sqliteTable(
	"cards",
	{
		suspended: integer("suspended", { mode: "boolean" }).notNull().default(false),
		id: text("id").primaryKey(),
		noteId: text("note_id")
			.notNull()
			.references(() => notes.id),
		/** Which card of the note this is. Basic notes use 0; cloze notes use the deletion number. */
		ordinal: integer("ordinal").notNull(),
		/** When the card should be shown next. */
		dueAt: timestamp("due_at").notNull(),
		/** Where the card is in its life: never reviewed, in short learning steps, or spaced by days. */
		status: text("status", { enum: ["new", "learning", "review"] }).notNull(),
		/** The scheduler's memory state as JSON. Core's scheduling module owns its shape. */
		memory: text("memory", { mode: "json" }).$type<unknown>().notNull(),
	},
	(table) => [
		uniqueIndex("cards_note_ordinal").on(table.noteId, table.ordinal),
		index("cards_status_due_at").on(table.status, table.dueAt),
	],
);

/** One user-visible edit. It groups the row changes that undo reverts together. */
export const changeSets = sqliteTable("change_sets", {
	duration: integer("duration"),
	/** Ascending, so the newest change set has the highest id. */
	id: integer("id").primaryKey({ autoIncrement: true }),
	/** Who made the edit: the user in the interface, or the agent. */
	origin: text("origin", { enum: ["user", "agent"] }).notNull(),
	/** A short sentence for the undo menu and the history, such as "Delete deck Spanish". */
	summary: text("summary").notNull(),
	createdAt: timestamp("created_at").notNull(),
	/** Set when the change set has been undone. */
	undoneAt: timestamp("undone_at"),
});

/** The before and after image of one row that a change set touched. */
export const rowChanges = sqliteTable(
	"row_changes",
	{
		/** Ascending in the order the changes were made. Undo replays them in reverse. */
		id: integer("id").primaryKey({ autoIncrement: true }),
		changeSetId: integer("change_set_id")
			.notNull()
			.references(() => changeSets.id),
		tableName: text("table_name", { enum: ["decks", "notes", "cards", "anki_history"] }).notNull(),
		rowId: text("row_id").notNull(),
		/** The row before the change as JSON, or null when the change created the row. */
		before: text("before", { mode: "json" }).$type<Record<string, unknown>>(),
		/** The row after the change as JSON, or null when the change deleted the row. */
		after: text("after", { mode: "json" }).$type<Record<string, unknown>>(),
	},
	(table) => [index("row_changes_change_set_id").on(table.changeSetId)],
);

/** One immutable source record per imported card, retained through subsequent edits. */
export const ankiHistory = sqliteTable("anki_history", {
	id: text("id").primaryKey(),
	source: text("source", { mode: "json" }).$type<unknown>().notNull(),
});
