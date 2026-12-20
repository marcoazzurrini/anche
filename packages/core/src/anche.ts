/**
 * The user's flashcard collection.
 *
 * This is the only way to read or change the collection. The interface and
 * the agent both use it, so every edit is validated, recorded and undoable in
 * the same way, whoever makes it.
 */
import { type Database, openDatabase, schema } from "@anche/db";
import { asc, count, eq } from "drizzle-orm";
import { Command, type CommandInput, type CommandResult, type Origin, type Rejection } from "./commands.ts";
import { CardId, DeckId, NoteId, newCardId, newDeckId, newNoteId } from "./ids.ts";
import { type Journal, startJournal, undoLatestChangeSet } from "./journal.ts";
import { NoteContent, cardFaces } from "./note-content.ts";

export type DeckSummary = { id: DeckId; name: string; noteCount: number; cardCount: number };

export type CardView = { id: CardId; ordinal: number; question: string; answer: string };

export type NoteView = { id: NoteId; deckId: DeckId; content: NoteContent; cards: CardView[] };

export type UndoResult = { kind: "undone"; summary: string } | { kind: "nothingToUndo" };

export type Anche = {
	/**
	 * Validates and applies one command. An applied command is one undo step.
	 * A rejected command changes nothing.
	 */
	execute: (command: CommandInput, options?: { origin?: Origin }) => CommandResult;
	/** Reverts the most recent command that has not been undone. */
	undo: () => UndoResult;
	/** All decks, oldest first. */
	decks: () => DeckSummary[];
	/** The notes of one deck with their cards, oldest first. Empty when the deck does not exist. */
	notes: (deckId: DeckId) => NoteView[];
	/** Releases the database file. The collection must not be used afterwards. */
	close: () => void;
};

export type AncheOptions = {
	/** The database file. Use `IN_MEMORY` for a collection that is discarded on close. */
	path: string;
	/** The clock. Tests replace it to get fixed timestamps. */
	now?: () => Date;
};

type Applied = Extract<CommandResult, { kind: "applied" }>;
type Outcome = Applied | Rejection;
type Context = { database: Database; journal: Journal; now: Date };

function isRejection(outcome: Outcome): outcome is Rejection {
	return outcome.kind !== "applied";
}

function findDeck(database: Database, deckId: DeckId) {
	return database.select().from(schema.decks).where(eq(schema.decks.id, deckId)).get();
}

function findNote(database: Database, noteId: NoteId) {
	return database.select().from(schema.notes).where(eq(schema.notes.id, noteId)).get();
}

function cardsOfNote(database: Database, noteId: string) {
	return database.select().from(schema.cards).where(eq(schema.cards.noteId, noteId)).orderBy(asc(schema.cards.ordinal)).all();
}

function insertCard({ database, journal }: Context, card: { noteId: NoteId; ordinal: number }): void {
	const id = newCardId();
	journal.track("cards", id, () => database.insert(schema.cards).values({ id, ...card }).run());
}

function deleteNoteWithCards({ database, journal }: Context, noteId: string): void {
	for (const card of cardsOfNote(database, noteId)) {
		journal.track("cards", card.id, () => database.delete(schema.cards).where(eq(schema.cards.id, card.id)).run());
	}
	journal.track("notes", noteId, () => database.delete(schema.notes).where(eq(schema.notes.id, noteId)).run());
}

function apply(context: Context, command: Command): Outcome {
	const { database, journal, now } = context;

	switch (command.kind) {
		case "createDeck": {
			const id = newDeckId();
			journal.track("decks", id, () =>
				database.insert(schema.decks).values({ id, name: command.name, createdAt: now }).run(),
			);
			return { kind: "applied", summary: `Create deck ${command.name}`, created: { kind: "deck", id } };
		}
		case "renameDeck": {
			const deck = findDeck(database, command.deckId);
			if (deck === undefined) return { kind: "deckNotFound", deckId: command.deckId };
			journal.track("decks", deck.id, () =>
				database.update(schema.decks).set({ name: command.name }).where(eq(schema.decks.id, deck.id)).run(),
			);
			return { kind: "applied", summary: `Rename deck ${deck.name} to ${command.name}`, created: null };
		}
		case "deleteDeck": {
			const deck = findDeck(database, command.deckId);
			if (deck === undefined) return { kind: "deckNotFound", deckId: command.deckId };
			const notes = database.select({ id: schema.notes.id }).from(schema.notes).where(eq(schema.notes.deckId, deck.id)).all();
			for (const note of notes) {
				deleteNoteWithCards(context, note.id);
			}
			journal.track("decks", deck.id, () => database.delete(schema.decks).where(eq(schema.decks.id, deck.id)).run());
			return { kind: "applied", summary: `Delete deck ${deck.name}`, created: null };
		}
		case "addNote": {
			const deck = findDeck(database, command.deckId);
			if (deck === undefined) return { kind: "deckNotFound", deckId: command.deckId };
			const id = newNoteId();
			journal.track("notes", id, () =>
				database
					.insert(schema.notes)
					.values({ id, deckId: command.deckId, content: command.content, createdAt: now, updatedAt: now })
					.run(),
			);
			for (const face of cardFaces(command.content)) {
				insertCard(context, { noteId: id, ordinal: face.ordinal });
			}
			return { kind: "applied", summary: `Add note to ${deck.name}`, created: { kind: "note", id } };
		}
		case "editNote": {
			const note = findNote(database, command.noteId);
			if (note === undefined) return { kind: "noteNotFound", noteId: command.noteId };
			journal.track("notes", note.id, () =>
				database
					.update(schema.notes)
					.set({ content: command.content, updatedAt: now })
					.where(eq(schema.notes.id, note.id))
					.run(),
			);
			// A card whose ordinal survives the edit is kept, so it keeps its review history.
			const wantedOrdinals = new Set(cardFaces(command.content).map((face) => face.ordinal));
			for (const card of cardsOfNote(database, note.id)) {
				if (wantedOrdinals.delete(card.ordinal)) continue;
				journal.track("cards", card.id, () => database.delete(schema.cards).where(eq(schema.cards.id, card.id)).run());
			}
			for (const ordinal of wantedOrdinals) {
				insertCard(context, { noteId: command.noteId, ordinal });
			}
			return { kind: "applied", summary: "Edit note", created: null };
		}
		case "deleteNote": {
			const note = findNote(database, command.noteId);
			if (note === undefined) return { kind: "noteNotFound", noteId: command.noteId };
			deleteNoteWithCards(context, note.id);
			return { kind: "applied", summary: "Delete note", created: null };
		}
		default: {
			const _exhaustive: never = command;
			return _exhaustive;
		}
	}
}

/** Opens the collection stored at `options.path`, creating it when it does not exist. */
export function openAnche(options: AncheOptions): Anche {
	const database = openDatabase(options.path);
	const now = options.now ?? (() => new Date());

	return {
		execute(input, { origin = "user" } = {}) {
			const parsed = Command.safeParse(input);
			if (!parsed.success) {
				return { kind: "rejected", reason: { kind: "invalidCommand", message: parsed.error.message } };
			}

			const outcome = database.transaction((): Outcome => {
				const journal = startJournal(database);
				const result = apply({ database, journal, now: now() }, parsed.data);
				if (!isRejection(result)) {
					journal.save({ origin, summary: result.summary, now: now() });
				}
				return result;
			});
			return isRejection(outcome) ? { kind: "rejected", reason: outcome } : outcome;
		},

		undo() {
			const summary = undoLatestChangeSet(database, now());
			return summary === null ? { kind: "nothingToUndo" } : { kind: "undone", summary };
		},

		decks() {
			const cardCounts = new Map(
				database
					.select({ deckId: schema.notes.deckId, cards: count(schema.cards.id) })
					.from(schema.notes)
					.innerJoin(schema.cards, eq(schema.cards.noteId, schema.notes.id))
					.groupBy(schema.notes.deckId)
					.all()
					.map((row) => [row.deckId, row.cards]),
			);
			return database
				.select({ id: schema.decks.id, name: schema.decks.name, noteCount: count(schema.notes.id) })
				.from(schema.decks)
				.leftJoin(schema.notes, eq(schema.notes.deckId, schema.decks.id))
				.groupBy(schema.decks.id)
				.orderBy(asc(schema.decks.createdAt), asc(schema.decks.id))
				.all()
				.map((deck) => ({
					id: DeckId.parse(deck.id),
					name: deck.name,
					noteCount: deck.noteCount,
					cardCount: cardCounts.get(deck.id) ?? 0,
				}));
		},

		notes(deckId) {
			return database
				.select()
				.from(schema.notes)
				.where(eq(schema.notes.deckId, deckId))
				.orderBy(asc(schema.notes.createdAt), asc(schema.notes.id))
				.all()
				.map((note) => {
					const content = NoteContent.parse(note.content);
					const faces = new Map(cardFaces(content).map((face) => [face.ordinal, face]));
					const cards = cardsOfNote(database, note.id).flatMap((card) => {
						const face = faces.get(card.ordinal);
						return face === undefined ? [] : [{ id: CardId.parse(card.id), ...face }];
					});
					return { id: NoteId.parse(note.id), deckId: DeckId.parse(note.deckId), content, cards };
				});
		},

		close() {
			database.$client.close();
		},
	};
}
