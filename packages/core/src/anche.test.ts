import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Anche, type CommandInput, type DeckId, IN_MEMORY, type NoteId, openAnche } from "./index.ts";

let anche: Anche;

beforeEach(() => {
	anche = openAnche({ path: IN_MEMORY });
});

afterEach(() => {
	anche.close();
});

function createDeck(name: string): DeckId {
	const result = anche.execute({ kind: "createDeck", name });
	if (result.kind !== "applied" || result.created?.kind !== "deck") {
		throw new Error(`Could not create deck ${name}: ${JSON.stringify(result)}`);
	}
	return result.created.id;
}

function addNote(deckId: DeckId, content: Extract<CommandInput, { kind: "addNote" }>["content"]): NoteId {
	const result = anche.execute({ kind: "addNote", deckId, content });
	if (result.kind !== "applied" || result.created?.kind !== "note") {
		throw new Error(`Could not add note: ${JSON.stringify(result)}`);
	}
	return result.created.id;
}

test("a new collection has no decks", () => {
	expect(anche.decks()).toEqual([]);
});

test("a created deck is listed with its trimmed name and no notes", () => {
	const id = createDeck("  Spanish  ");

	expect(anche.decks()).toEqual([
		{ id, name: "Spanish", noteCount: 0, cardCount: 0, due: { new: 0, learning: 0, review: 0 } },
	]);
});

test("decks are listed oldest first", () => {
	createDeck("Spanish");
	createDeck("Anatomy");

	expect(anche.decks().map((deck) => deck.name)).toEqual(["Spanish", "Anatomy"]);
});

test("renaming a deck changes its name and keeps its notes", () => {
	const id = createDeck("Spanish");
	addNote(id, { kind: "basic", front: "hola", back: "hello" });

	const result = anche.execute({ kind: "renameDeck", deckId: id, name: "Español" });

	expect(result).toEqual({ kind: "applied", summary: "Rename deck Spanish to Español", created: null });
	expect(anche.decks()).toMatchObject([{ id, name: "Español", noteCount: 1, cardCount: 1 }]);
});

test("a basic note produces one card with its front and back", () => {
	const deckId = createDeck("Spanish");

	const noteId = addNote(deckId, { kind: "basic", front: "hola", back: "hello" });

	const [note] = anche.notes(deckId);
	expect(note?.id).toBe(noteId);
	expect(note?.cards.map(({ ordinal, question, answer }) => ({ ordinal, question, answer }))).toEqual([
		{ ordinal: 0, question: "hola", answer: "hello" },
	]);
});

test("a cloze note produces one card per deletion number", () => {
	const deckId = createDeck("Geography");

	addNote(deckId, { kind: "cloze", text: "{{c1::Paris}} is the capital of {{c2::France::a country}}." });

	const [note] = anche.notes(deckId);
	expect(note?.cards.map(({ ordinal, question, answer }) => ({ ordinal, question, answer }))).toEqual([
		{ ordinal: 1, question: "[...] is the capital of France.", answer: "Paris is the capital of France." },
		{ ordinal: 2, question: "Paris is the capital of [a country].", answer: "Paris is the capital of France." },
	]);
	expect(anche.decks()[0]).toMatchObject({ noteCount: 1, cardCount: 2 });
});

test("deletions that share a number are hidden together on one card", () => {
	const deckId = createDeck("Chemistry");

	addNote(deckId, { kind: "cloze", text: "Water is {{c1::two}} hydrogen and {{c1::one}} oxygen." });

	expect(anche.notes(deckId)[0]?.cards.map((card) => card.question)).toEqual(["Water is [...] hydrogen and [...] oxygen."]);
});

test("editing a cloze note keeps the cards whose deletion survives and removes the rest", () => {
	const deckId = createDeck("Geography");
	const noteId = addNote(deckId, { kind: "cloze", text: "{{c1::Paris}} is in {{c2::France}}." });
	const [firstCard, secondCard] = anche.notes(deckId)[0]?.cards ?? [];

	anche.execute({ kind: "editNote", noteId, content: { kind: "cloze", text: "{{c1::Paris}} is in {{c3::Europe}}." } });

	const cards = anche.notes(deckId)[0]?.cards ?? [];
	expect(cards.map((card) => card.ordinal)).toEqual([1, 3]);
	expect(cards[0]?.id).toBe(firstCard?.id);
	expect(cards.map((card) => card.id)).not.toContain(secondCard?.id);
	expect(cards[1]?.question).toBe("Paris is in [...].");
});

test("deleting a note removes it and its cards", () => {
	const deckId = createDeck("Spanish");
	const kept = addNote(deckId, { kind: "basic", front: "hola", back: "hello" });
	const deleted = addNote(deckId, { kind: "basic", front: "adiós", back: "goodbye" });

	anche.execute({ kind: "deleteNote", noteId: deleted });

	expect(anche.notes(deckId).map((note) => note.id)).toEqual([kept]);
	expect(anche.decks()[0]).toMatchObject({ noteCount: 1, cardCount: 1 });
});

test("deleting a deck removes its notes and leaves other decks alone", () => {
	const spanish = createDeck("Spanish");
	const anatomy = createDeck("Anatomy");
	addNote(spanish, { kind: "basic", front: "hola", back: "hello" });
	addNote(anatomy, { kind: "basic", front: "femur", back: "thigh bone" });

	const result = anche.execute({ kind: "deleteDeck", deckId: spanish });

	expect(result).toEqual({ kind: "applied", summary: "Delete deck Spanish", created: null });
	expect(anche.decks()).toMatchObject([{ id: anatomy, name: "Anatomy", noteCount: 1, cardCount: 1 }]);
	expect(anche.notes(spanish)).toEqual([]);
});

test("undo restores a deleted deck with the same notes and cards", () => {
	const deckId = createDeck("Geography");
	addNote(deckId, { kind: "cloze", text: "{{c1::Paris}} is in {{c2::France}}." });
	addNote(deckId, { kind: "basic", front: "Capital of Italy?", back: "Rome" });
	const decksBefore = anche.decks();
	const notesBefore = anche.notes(deckId);
	anche.execute({ kind: "deleteDeck", deckId });

	const result = anche.undo();

	expect(result).toEqual({ kind: "undone", summary: "Delete deck Geography" });
	expect(anche.decks()).toEqual(decksBefore);
	expect(anche.notes(deckId)).toEqual(notesBefore);
});

test("undo reverts commands newest first, one command per step", () => {
	const deckId = createDeck("Spanish");
	anche.execute({ kind: "renameDeck", deckId, name: "Español" });

	expect(anche.undo()).toEqual({ kind: "undone", summary: "Rename deck Spanish to Español" });
	expect(anche.decks().map((deck) => deck.name)).toEqual(["Spanish"]);

	expect(anche.undo()).toEqual({ kind: "undone", summary: "Create deck Spanish" });
	expect(anche.decks()).toEqual([]);

	expect(anche.undo()).toEqual({ kind: "nothingToUndo" });
});

test("a command made after an undo is the next one to be undone", () => {
	createDeck("Spanish");
	createDeck("Anatomy");
	anche.undo();
	createDeck("Chemistry");

	anche.undo();

	expect(anche.decks().map((deck) => deck.name)).toEqual(["Spanish"]);
});

test.each<{ name: string; command: CommandInput; reason: string }>([
	{ name: "a blank deck name", command: { kind: "createDeck", name: "   " }, reason: "invalidCommand" },
	{ name: "a rename of an unknown deck", command: { kind: "renameDeck", deckId: "missing", name: "X" }, reason: "deckNotFound" },
	{ name: "a delete of an unknown deck", command: { kind: "deleteDeck", deckId: "missing" }, reason: "deckNotFound" },
	{
		name: "a note for an unknown deck",
		command: { kind: "addNote", deckId: "missing", content: { kind: "basic", front: "a", back: "b" } },
		reason: "deckNotFound",
	},
	{
		name: "an edit of an unknown note",
		command: { kind: "editNote", noteId: "missing", content: { kind: "basic", front: "a", back: "b" } },
		reason: "noteNotFound",
	},
	{ name: "a delete of an unknown note", command: { kind: "deleteNote", noteId: "missing" }, reason: "noteNotFound" },
])("$name is rejected, changes nothing and adds no undo step", ({ command, reason }) => {
	const deckId = createDeck("Spanish");
	addNote(deckId, { kind: "basic", front: "hola", back: "hello" });
	const decksBefore = anche.decks();

	const result = anche.execute(command);

	expect(result).toMatchObject({ kind: "rejected", reason: { kind: reason } });
	expect(anche.decks()).toEqual(decksBefore);
	expect(anche.undo()).toEqual({ kind: "undone", summary: "Add note to Spanish" });
});

test.each([
	{ name: "a blank front", content: { kind: "basic", front: " ", back: "hello" } },
	{ name: "a blank back", content: { kind: "basic", front: "hola", back: "" } },
	{ name: "a cloze text without a deletion", content: { kind: "cloze", text: "Paris is in France." } },
] as const)("a note with $name is rejected", ({ content }) => {
	const deckId = createDeck("Spanish");

	const result = anche.execute({ kind: "addNote", deckId, content });

	expect(result).toMatchObject({ kind: "rejected", reason: { kind: "invalidCommand" } });
	expect(anche.notes(deckId)).toEqual([]);
});

test("the collection is still there after the file is closed and reopened", async () => {
	const directory = await mkdtemp(join(tmpdir(), "anche-test-"));
	const path = join(directory, "collection.db");
	try {
		const first = openAnche({ path });
		const created = first.execute({ kind: "createDeck", name: "Spanish" });
		const decksBefore = first.decks();
		first.close();

		const second = openAnche({ path });
		const decksAfter = second.decks();
		const undone = second.undo();
		second.close();

		expect(created.kind).toBe("applied");
		expect(decksAfter).toEqual(decksBefore);
		expect(undone).toEqual({ kind: "undone", summary: "Create deck Spanish" });
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
});
