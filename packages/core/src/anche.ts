/**
 * The user's flashcard collection.
 *
 * This is the only way to read or change the collection. The interface and
 * the agent both use it, so every edit is validated, recorded and undoable in
 * the same way, whoever makes it.
 */
import { type Database, openDatabase, schema } from "@anche/db";
import { and, asc, count, eq, lt, lte, sql } from "drizzle-orm";
import { Command, type CommandInput, type CommandResult, type Origin, type Rejection } from "./commands.ts";
import { CardId, DeckId, NoteId, newCardId, newDeckId, newNoteId } from "./ids.ts";
import { type Journal, startJournal, undoLatestChangeSet } from "./journal.ts";
import { NoteContent, cardFaces } from "./note-content.ts";
import { type Rating, type Schedule, endOfStudyDay, newSchedule, previewDueDates, reschedule } from "./scheduling.ts";

/** How many cards wait to be studied in the current study day, by kind. */
export type DueCounts = {
	/** Never reviewed. */
	new: number;
	/** In short learning steps that fall due before the study day ends. */
	learning: number;
	/** Spaced reviews that fall due before the study day ends. */
	review: number;
};

export type DeckSummary = { id: DeckId; name: string; noteCount: number; cardCount: number; due: DueCounts };

/** A card to study now. */
export type StudyCard = CardView & {
	noteId: NoteId;
	deckId: DeckId;
	/** When the card would next be due for each rating the user could give. */
	dueAfter: Record<Rating, Date>;
};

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
	/**
	 * The card to study now, or null when nothing is due at this moment.
	 * Learning cards come first, then reviews, then new cards. Pass a deck to
	 * study only that deck.
	 */
	nextCard: (deckId?: DeckId) => StudyCard | null;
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

function insertCard({ database, journal, now }: Context, card: { noteId: NoteId; ordinal: number }): void {
	const id = newCardId();
	journal.track("cards", id, () => database.insert(schema.cards).values({ id, ...card, ...newSchedule(now) }).run());
}

/** Selects the cards that can be studied at `now`: every new card, and learning and review cards that are due. */
function isStudyableAt(now: Date) {
	return sql`(
		${schema.cards.status} = 'new'
		or (${schema.cards.status} = 'learning' and ${lte(schema.cards.dueAt, now)})
		or (${schema.cards.status} = 'review' and ${lt(schema.cards.dueAt, endOfStudyDay(now))})
	)`;
}

/** Learning cards first, then reviews, then new cards. Within a kind, the card due earliest comes first. */
const STUDY_ORDER = [
	sql`case ${schema.cards.status} when 'learning' then 0 when 'review' then 1 else 2 end`,
	asc(schema.cards.dueAt),
	asc(schema.cards.id),
];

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
		case "reviewCard": {
			const card = database.select().from(schema.cards).where(eq(schema.cards.id, command.cardId)).get();
			if (card === undefined) return { kind: "cardNotFound", cardId: command.cardId };
			const schedule: Schedule = { dueAt: card.dueAt, status: card.status, memory: card.memory };
			const next = reschedule({ schedule, rating: command.rating, now });
			journal.track("cards", card.id, () =>
				database.update(schema.cards).set(next).where(eq(schema.cards.id, card.id)).run(),
			);
			return { kind: "applied", summary: `Review card as ${command.rating}`, created: null };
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
			const endOfDay = endOfStudyDay(now());
			const dueBeforeEndOfDay = lt(schema.cards.dueAt, endOfDay);
			const cardCounts = new Map(
				database
					.select({
						deckId: schema.notes.deckId,
						cards: count(schema.cards.id),
						new: sql<number>`coalesce(sum(${schema.cards.status} = 'new'), 0)`,
						learning: sql<number>`coalesce(sum(${schema.cards.status} = 'learning' and ${dueBeforeEndOfDay}), 0)`,
						review: sql<number>`coalesce(sum(${schema.cards.status} = 'review' and ${dueBeforeEndOfDay}), 0)`,
					})
					.from(schema.notes)
					.innerJoin(schema.cards, eq(schema.cards.noteId, schema.notes.id))
					.groupBy(schema.notes.deckId)
					.all()
					.map(({ deckId, ...counts }) => [deckId, counts]),
			);
			return database
				.select({ id: schema.decks.id, name: schema.decks.name, noteCount: count(schema.notes.id) })
				.from(schema.decks)
				.leftJoin(schema.notes, eq(schema.notes.deckId, schema.decks.id))
				.groupBy(schema.decks.id)
				.orderBy(asc(schema.decks.createdAt), asc(schema.decks.id))
				.all()
				.map((deck) => {
					const counts = cardCounts.get(deck.id) ?? { cards: 0, new: 0, learning: 0, review: 0 };
					return {
						id: DeckId.parse(deck.id),
						name: deck.name,
						noteCount: deck.noteCount,
						cardCount: counts.cards,
						due: { new: counts.new, learning: counts.learning, review: counts.review },
					};
				});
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

		nextCard(deckId) {
			const at = now();
			const row = database
				.select({ card: schema.cards, note: schema.notes })
				.from(schema.cards)
				.innerJoin(schema.notes, eq(schema.notes.id, schema.cards.noteId))
				.where(and(isStudyableAt(at), deckId === undefined ? undefined : eq(schema.notes.deckId, deckId)))
				.orderBy(...STUDY_ORDER)
				.limit(1)
				.get();
			if (row === undefined) return null;

			const face = cardFaces(NoteContent.parse(row.note.content)).find((candidate) => candidate.ordinal === row.card.ordinal);
			if (face === undefined) {
				throw new Error(`Card ${row.card.id} has no matching deletion in note ${row.note.id}`);
			}
			const schedule: Schedule = { dueAt: row.card.dueAt, status: row.card.status, memory: row.card.memory };
			return {
				id: CardId.parse(row.card.id),
				noteId: NoteId.parse(row.note.id),
				deckId: DeckId.parse(row.note.deckId),
				...face,
				dueAfter: previewDueDates({ schedule, now: at }),
			};
		},

		close() {
			database.$client.close();
		},
	};
}
