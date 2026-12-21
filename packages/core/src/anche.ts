import { statistics } from "./statistics.ts";
/**
 * The user's flashcard collection.
 *
 * This is the only way to read or change the collection. The interface and
 * the agent both use it, so every edit is validated, recorded and undoable in
 * the same way, whoever makes it.
 */
import { type Database, openDatabase, schema } from "@anche/db";
import { inArray, and, asc, count, eq, lt, lte, ne, sql } from "drizzle-orm";
import { Source, ratings, importedSchedule } from "./anki.ts";
import { Command, type CommandInput, type CommandResult, type Origin, type Rejection } from "./commands.ts";
import { CardId, DeckId, NoteId, newCardId, newDeckId, newNoteId } from "./ids.ts";
import { type Journal, startJournal, undoLatestChangeSet } from "./journal.ts";
import { NoteContent, cardFaces } from "./note-content.ts";
import {
	Rating,
	type Schedule,
	endOfStudyDay,
	newSchedule,
	makeScheduler,
	previewDueDates,
	reschedule,
	reviewHistory,
	studyHistory,
	studyDayEnds,
} from "./scheduling.ts";

/** How many cards wait to be studied in the current study day, by kind. */
export type DueCounts = {
	/** Never reviewed. */
	new: number;
	/** In short learning steps that fall due before the study day ends. */
	learning: number;
	/** Spaced reviews that fall due before the study day ends. */
	review: number;
};

export type DeckSummary = {
	parentId?: string;
	depth?: number;
	id: DeckId;
	name: string;
	noteCount: number;
	cardCount: number;
	due: DueCounts;
};

/** A card to study now. */
export type StudyCard = CardView & {
	history: ReturnType<typeof studyHistory>;
	tags: string;
	content: NoteContent;
	noteId: NoteId;
	deckId: DeckId;
	/** When the card would next be due for each rating the user could give. */
	dueAfter: Record<Rating, Date>;
};

export type CardView = { suspended?: boolean; id: CardId; ordinal: number; question: string; answer: string };

export type NoteView = { tags?: string; id: NoteId; deckId: DeckId; content: NoteContent; cards: CardView[] };

/** A reviewed card whose interval is at least this many days is mature. Matches Anki. */
const MATURE_INTERVAL_DAYS = 21;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const OVERVIEW_LIST_LENGTH = 6;

/** What the page of one deck shows beyond the deck's summary. */
export type DeckOverview = {
	deck: DeckSummary;
	/**
	 * Every card of the deck, by how well it is known. A young or mature card
	 * has been reviewed at least once; a mature card's interval is 21 days or more.
	 */
	maturity: { new: number; young: number; mature: number };
	/** Cards of notes added in the last seven days. */
	cardsAddedThisWeek: number;
	/** The first card of each of the newest notes, newest first. At most six. */
	recentlyAdded: (CardView & { addedAt: Date })[];
	/** The cards the user has forgotten most often, worst first. At most six; cards never forgotten are left out. */
	hardestCards: (CardView & { lapses: number })[];
};

export type UndoResult = { kind: "undone"; summary: string } | { kind: "nothingToUndo" };

export type Anche = {
	setRetention: (percent: number) => Promise<void>;
	statistics: (id: DeckId | undefined, days: number) => ReturnType<typeof statistics>;
	fresh: (notes: import("./anki.ts").AnkiNotes) => import("./anki.ts").AnkiNotes;
	reviews: () => { at: number; rating: Rating }[];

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
	/** Statistics for the page of one deck, or null when the deck does not exist. */
	deckOverview: (deckId: DeckId) => DeckOverview | null;
	/**
	 * How many reviewed cards fall due on each of the next `days` study days,
	 * today first. Today includes overdue cards. New cards are not counted,
	 * because nothing schedules them yet. Pass a deck to count only that deck.
	 */
	forecast: (options: { deckId?: DeckId; days: number }) => number[];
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
type Context = {
	database: Database;
	journal: Journal;
	engine: Awaited<ReturnType<typeof makeScheduler>> | undefined;
	now: Date;
};

function isRejection(outcome: Outcome): outcome is Rejection {
	return outcome.kind !== "applied";
}

const legacy = (c: ReturnType<typeof Source.parse>["card"]) => JSON.stringify([c.nid, c.ord, c.fields]);
const identity = (c: ReturnType<typeof Source.parse>["card"]) => (c.guid ? c.guid + ":" + c.ord : legacy(c));
function fresh(db: Database, notes: import("./anki.ts").AnkiNotes) {
	const keys = new Set<string>();
	for (const { source } of db
		.select({ source: schema.ankiHistory.source })
		.from(schema.ankiHistory)
		.innerJoin(schema.cards, eq(schema.cards.id, schema.ankiHistory.id))
		.all())
		keys.add(identity(Source.parse(source).card));
	return notes.filter((note) => {
		if (note.sources.some(({ card }) => keys.has(identity(card)) || keys.has(legacy(card)))) return false;
		for (const { card } of note.sources) keys.add(identity(card));
		return true;
	});
}
function scope(db: Database, id: string) {
	const ids = new Set([id]);
	const rows = db.select().from(schema.decks).all();
	for (const parent of ids) for (const row of rows) if (row.parentId === parent) ids.add(row.id);
	return [...ids];
}
function tree(rows: DeckSummary[]) {
	const result: DeckSummary[] = [];
	const children = Map.groupBy(rows, (d) => d.parentId);
	function visit(deck: DeckSummary, depth: number) {
		result.push(deck);
		if (depth) deck.depth = depth;
		for (const child of children.get(deck.id) ?? []) {
			visit(child, depth + 1);
			deck.noteCount += child.noteCount;
			deck.cardCount += child.cardCount;
			for (const k of ["new", "learning", "review"] as const) deck.due[k] += child.due[k];
		}
	}
	for (const root of rows) if (!root.parentId) visit(root, 0);
	return result;
}
function findDeck(database: Database, deckId: DeckId) {
	return database.select().from(schema.decks).where(eq(schema.decks.id, deckId)).get();
}

function findNote(database: Database, noteId: NoteId) {
	return database.select().from(schema.notes).where(eq(schema.notes.id, noteId)).get();
}

function cardsOfNote(database: Database, noteId: string) {
	return database
		.select()
		.from(schema.cards)
		.where(eq(schema.cards.noteId, noteId))
		.orderBy(asc(schema.cards.ordinal))
		.all();
}

function insertCard({ database, journal, now }: Context, card: { noteId: NoteId; ordinal: number }): void {
	const id = newCardId();
	journal.track("cards", id, () =>
		database
			.insert(schema.cards)
			.values({ id, ...card, ...newSchedule(now) })
			.run(),
	);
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
		case "addNotes": {
			if (!findDeck(database, command.deckId)) return { kind: "deckNotFound", deckId: command.deckId };
			for (const content of command.notes) apply(context, { kind: "addNote", deckId: command.deckId, content });
			return { kind: "applied", summary: `Add ${command.notes.length} notes`, created: null };
		}
		case "deleteNotes": {
			const ids = new Set(command.ids);
			for (const noteId of ids) if (!findNote(database, noteId)) return { kind: "noteNotFound", noteId };
			for (const id of ids) deleteNoteWithCards(context, id);
			return { kind: "applied", summary: `Delete ${ids.size} notes`, created: null };
		}
		case "suspend": {
			const card = database.select().from(schema.cards).where(eq(schema.cards.id, command.cardId)).get();
			if (!card) return { kind: "cardNotFound", cardId: command.cardId };
			journal.track("cards", card.id, () =>
				database.update(schema.cards).set({ suspended: command.suspended }).where(eq(schema.cards.id, card.id)).run(),
			);
			return { kind: "applied", summary: command.suspended ? "Suspend card" : "Resume card", created: null };
		}
		case "groupDecks": {
			const roots = command.ids.map((id) => findDeck(database, id));
			if (new Set(command.ids).size !== roots.length || roots.some((d) => !d || d.parentId))
				return { kind: "invalidCommand", message: "Select separate top-level decks." };
			const id = newDeckId();
			journal.track("decks", id, () =>
				database.insert(schema.decks).values({ id, name: command.name, createdAt: now }).run(),
			);
			for (const child of command.ids)
				journal.track("decks", child, () =>
					database.update(schema.decks).set({ parentId: id }).where(eq(schema.decks.id, child)).run(),
				);
			return { kind: "applied", summary: "Group decks under " + command.name, created: { kind: "deck", id } };
		}
		case "importAnki": {
			const decks = new Map<string, DeckId>();
			const byId = new Map(
				database
					.select()
					.from(schema.decks)
					.all()
					.map((row) => [row.id, row]),
			);
			for (const row of byId.values()) {
				let path = "::" + row.name;
				let parent = row.parentId;
				while (parent) {
					const ancestor = byId.get(parent);
					if (!ancestor) break;
					path = "::" + ancestor.name + path;
					parent = ancestor.parentId;
				}
				if (!decks.has(path)) decks.set(path, DeckId.parse(row.id));
			}
			let added = 0;
			for (const { deck, content, sources } of fresh(database, command.notes)) {
				added++;
				let parentId: DeckId | undefined;
				let path = "";
				for (const name of deck
					.split("::")
					.map((x) => x.trim())
					.filter(Boolean)) {
					path += "::" + name;
					let current = decks.get(path);
					if (!current) {
						const id = newDeckId();
						journal.track("decks", id, () =>
							database.insert(schema.decks).values({ id, name, parentId, createdAt: now }).run(),
						);
						decks.set(path, id);
						current = id;
					}
					parentId = current;
				}
				if (!parentId) throw new Error("Missing deck name");
				const deckId = parentId;
				const noteId = newNoteId();
				const note = { tags: sources[0]?.card.tags ?? "", id: noteId, deckId, content, createdAt: now, updatedAt: now };
				journal.track("notes", noteId, () => database.insert(schema.notes).values(note).run());
				for (const [index, face] of cardFaces(content).entries()) {
					const source = sources[index];
					if (!source) throw new Error("Missing card history");
					const id = newCardId();
					const schedule = importedSchedule(source, now);
					journal.track("cards", id, () =>
						database
							.insert(schema.cards)
							.values({ id, noteId, suspended: source.card.queue === -1, ordinal: face.ordinal, ...schedule })
							.run(),
					);
					journal.track("anki_history", id, () => database.insert(schema.ankiHistory).values({ id, source }).run());
				}
			}
			return { kind: "applied", summary: `Import ${added} Anki notes`, created: null };
		}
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
			for (const child of database.select().from(schema.decks).where(eq(schema.decks.parentId, deck.id)).all())
				journal.track("decks", child.id, () =>
					database.update(schema.decks).set({ parentId: deck.parentId }).where(eq(schema.decks.id, child.id)).run(),
				);
			const notes = database
				.select({ id: schema.notes.id })
				.from(schema.notes)
				.where(eq(schema.notes.deckId, deck.id))
				.all();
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
					.values({
						id,
						deckId: command.deckId,
						tags: command.tags,
						content: command.content,
						createdAt: now,
						updatedAt: now,
					})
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
					.set({ tags: command.tags, content: command.content, updatedAt: now })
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
			if (card === undefined || card.suspended) return { kind: "cardNotFound", cardId: command.cardId };
			const schedule: Schedule = { dueAt: card.dueAt, status: card.status, memory: card.memory };
			const next = reschedule({ schedule, rating: command.rating, now }, context.engine);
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
	let engine: Context["engine"];
	const now = options.now ?? (() => new Date());

	return {
		async setRetention(percent) {
			engine = await makeScheduler(percent);
		},
		fresh: (notes) => fresh(database, notes),
		statistics(id, days) {
			return statistics(database, id ? scope(database, id) : undefined, days, now());
		},
		reviews() {
			const imported = database
				.select()
				.from(schema.ankiHistory)
				.all()
				.flatMap((row) => ratings(Source.parse(row.source)));
			const changes = schema.changeSets;
			return database
				.select({ at: changes.createdAt, summary: changes.summary })
				.from(changes)
				.where(sql`${changes.undoneAt} is null and ${changes.summary} like 'Review card as %'`)
				.all()
				.flatMap((row) => {
					const rating = Rating.safeParse(row.summary.slice("Review card as ".length));
					return rating.success ? [{ at: row.at.getTime(), rating: rating.data }] : [];
				})
				.concat(imported);
		},
		execute(input, { origin = "user" } = {}) {
			const parsed = Command.safeParse(input);
			if (!parsed.success) {
				return { kind: "rejected", reason: { kind: "invalidCommand", message: parsed.error.message } };
			}

			const outcome = database.transaction((): Outcome => {
				const journal = startJournal(database);
				const result = apply({ database, journal, engine, now: now() }, parsed.data);
				if (!isRejection(result)) {
					journal.save({
						duration: parsed.data.kind === "reviewCard" ? parsed.data.duration : undefined,
						origin,
						summary: result.summary,
						now: now(),
					});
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
						new: sql<number>`coalesce(sum(not ${schema.cards.suspended} and ${schema.cards.status} = 'new'), 0)`,
						learning: sql<number>`coalesce(sum(not ${schema.cards.suspended} and ${schema.cards.status} = 'learning' and ${dueBeforeEndOfDay}), 0)`,
						review: sql<number>`coalesce(sum(not ${schema.cards.suspended} and ${schema.cards.status} = 'review' and ${dueBeforeEndOfDay}), 0)`,
					})
					.from(schema.notes)
					.innerJoin(schema.cards, eq(schema.cards.noteId, schema.notes.id))
					.groupBy(schema.notes.deckId)
					.all()
					.map(({ deckId, ...counts }) => [deckId, counts]),
			);
			return tree(
				database
					.select({
						parentId: schema.decks.parentId,
						id: schema.decks.id,
						name: schema.decks.name,
						noteCount: count(schema.notes.id),
					})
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
							...(deck.parentId ? { parentId: deck.parentId } : {}),
							noteCount: deck.noteCount,
							cardCount: counts.cards,
							due: { new: counts.new, learning: counts.learning, review: counts.review },
						};
					}),
			);
		},

		notes(deckId) {
			return database
				.select()
				.from(schema.notes)
				.where(inArray(schema.notes.deckId, scope(database, deckId)))
				.orderBy(asc(schema.notes.createdAt), asc(schema.notes.id))
				.all()
				.map((note) => {
					const content = NoteContent.parse(note.content);
					const faces = new Map(cardFaces(content).map((face) => [face.ordinal, face]));
					const cards = cardsOfNote(database, note.id).flatMap((card) => {
						const face = faces.get(card.ordinal);
						return face === undefined
							? []
							: [{ ...(card.suspended ? { suspended: true } : {}), id: CardId.parse(card.id), ...face }];
					});
					return {
						...(note.tags ? { tags: note.tags } : {}),
						id: NoteId.parse(note.id),
						deckId: DeckId.parse(note.deckId),
						content,
						cards,
					};
				});
		},

		nextCard(deckId) {
			const at = now();
			const row = database
				.select({ card: schema.cards, note: schema.notes })
				.from(schema.cards)
				.innerJoin(schema.notes, eq(schema.notes.id, schema.cards.noteId))
				.where(
					and(
						eq(schema.cards.suspended, false),
						isStudyableAt(at),
						deckId === undefined ? undefined : inArray(schema.notes.deckId, scope(database, deckId)),
					),
				)
				.orderBy(...STUDY_ORDER)
				.limit(1)
				.get();
			if (row === undefined) return null;

			const face = cardFaces(NoteContent.parse(row.note.content)).find(
				(candidate) => candidate.ordinal === row.card.ordinal,
			);
			if (face === undefined) {
				throw new Error(`Card ${row.card.id} has no matching deletion in note ${row.note.id}`);
			}
			const schedule: Schedule = { dueAt: row.card.dueAt, status: row.card.status, memory: row.card.memory };
			return {
				id: CardId.parse(row.card.id),
				noteId: NoteId.parse(row.note.id),
				deckId: DeckId.parse(row.note.deckId),
				...face,
				history: studyHistory(schedule),
				tags: row.note.tags,
				content: NoteContent.parse(row.note.content),
				dueAfter: previewDueDates({ schedule, now: at }, engine),
			};
		},

		deckOverview(deckId) {
			const deck = this.decks().find((candidate) => candidate.id === deckId);
			if (deck === undefined) return null;

			const weekAgo = new Date(now().getTime() - WEEK_MS);
			const maturity = { new: 0, young: 0, mature: 0 };
			let cardsAddedThisWeek = 0;
			const lapsed: { cardId: CardId; lapses: number }[] = [];
			const rows = database
				.select({ card: schema.cards, addedAt: schema.notes.createdAt })
				.from(schema.cards)
				.innerJoin(schema.notes, eq(schema.notes.id, schema.cards.noteId))
				.where(inArray(schema.notes.deckId, scope(database, deckId)))
				.all();
			for (const { card, addedAt } of rows) {
				if (addedAt >= weekAgo) cardsAddedThisWeek += 1;
				if (card.status === "new") {
					maturity.new += 1;
					continue;
				}
				const history = reviewHistory({ dueAt: card.dueAt, status: card.status, memory: card.memory });
				maturity[history.intervalDays >= MATURE_INTERVAL_DAYS ? "mature" : "young"] += 1;
				if (history.lapses > 0) lapsed.push({ cardId: CardId.parse(card.id), lapses: history.lapses });
			}

			const notes = this.notes(deckId);
			const cardsById = new Map(notes.flatMap((note) => note.cards).map((card) => [card.id, card]));
			const addedAtByNote = new Map(rows.map(({ card, addedAt }) => [card.noteId, addedAt]));

			return {
				deck,
				maturity,
				cardsAddedThisWeek,
				// `notes` lists oldest first, so the newest notes are at the end.
				recentlyAdded: notes
					.toReversed()
					.slice(0, OVERVIEW_LIST_LENGTH)
					.flatMap((note) => {
						const card = note.cards[0];
						const addedAt = addedAtByNote.get(note.id);
						return card === undefined || addedAt === undefined ? [] : [{ ...card, addedAt }];
					}),
				hardestCards: lapsed
					.toSorted((a, b) => b.lapses - a.lapses || a.cardId.localeCompare(b.cardId))
					.slice(0, OVERVIEW_LIST_LENGTH)
					.flatMap(({ cardId, lapses }) => {
						const card = cardsById.get(cardId);
						return card === undefined ? [] : [{ ...card, lapses }];
					}),
			};
		},

		forecast({ deckId, days }) {
			const ends = studyDayEnds({ now: now(), days });
			const lastEnd = ends.at(-1);
			if (lastEnd === undefined) return [];
			const dueDates = database
				.select({ dueAt: schema.cards.dueAt })
				.from(schema.cards)
				.innerJoin(schema.notes, eq(schema.notes.id, schema.cards.noteId))
				.where(
					and(
						ne(schema.cards.status, "new"),
						eq(schema.cards.suspended, false),
						lt(schema.cards.dueAt, lastEnd),
						deckId === undefined ? undefined : inArray(schema.notes.deckId, scope(database, deckId)),
					),
				)
				.all();
			const counts = ends.map(() => 0);
			for (const { dueAt } of dueDates) {
				const day = ends.findIndex((end) => dueAt < end);
				if (counts[day] !== undefined) counts[day] += 1;
			}
			return counts;
		},

		close() {
			database.$client.close();
		},
	};
}
