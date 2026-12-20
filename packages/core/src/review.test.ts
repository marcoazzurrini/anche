import { afterEach, beforeEach, expect, test } from "bun:test";
import { type Anche, type DeckId, IN_MEMORY, type Rating, type StudyCard, openAnche } from "./index.ts";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** 09:00 local time, well inside a study day. */
const MORNING = new Date(2026, 0, 5, 9, 0, 0);

let clock: Date;
let anche: Anche;

beforeEach(() => {
	clock = new Date(MORNING);
	anche = openAnche({ path: IN_MEMORY, now: () => new Date(clock) });
});

afterEach(() => {
	anche.close();
});

function wait(milliseconds: number): void {
	clock = new Date(clock.getTime() + milliseconds);
}

function createDeck(name: string): DeckId {
	const result = anche.execute({ kind: "createDeck", name });
	if (result.kind !== "applied" || result.created?.kind !== "deck") throw new Error("Could not create the deck");
	return result.created.id;
}

function addBasicNote(deckId: DeckId, front: string): void {
	const result = anche.execute({ kind: "addNote", deckId, content: { kind: "basic", front, back: `answer to ${front}` } });
	if (result.kind !== "applied") throw new Error("Could not add the note");
}

function nextCard(deckId?: DeckId): StudyCard {
	const card = anche.nextCard(deckId);
	if (card === null) throw new Error("Expected a card to study, but nothing is due");
	return card;
}

function review(card: StudyCard, rating: Rating): void {
	const result = anche.execute({ kind: "reviewCard", cardId: card.id, rating });
	if (result.kind !== "applied") throw new Error(`Could not review the card: ${JSON.stringify(result)}`);
}

function dueCounts(deckId: DeckId) {
	return anche.decks().find((deck) => deck.id === deckId)?.due;
}

test("an empty collection has nothing to study", () => {
	expect(anche.nextCard()).toBeNull();
});

test("a new note can be studied at once and counts as new", () => {
	const deckId = createDeck("Spanish");
	addBasicNote(deckId, "hola");

	expect(nextCard()).toMatchObject({ deckId, question: "hola", answer: "answer to hola" });
	expect(dueCounts(deckId)).toEqual({ new: 1, learning: 0, review: 0 });
});

test("a better rating never brings the card back sooner", () => {
	const deckId = createDeck("Spanish");
	addBasicNote(deckId, "hola");

	const { dueAfter } = nextCard();

	expect(dueAfter.again.getTime()).toBeGreaterThan(clock.getTime());
	expect(dueAfter.hard.getTime()).toBeGreaterThanOrEqual(dueAfter.again.getTime());
	expect(dueAfter.good.getTime()).toBeGreaterThanOrEqual(dueAfter.hard.getTime());
	expect(dueAfter.easy.getTime()).toBeGreaterThanOrEqual(dueAfter.good.getTime());
});

test("a card rated again comes back within minutes, and not before", () => {
	const deckId = createDeck("Spanish");
	addBasicNote(deckId, "hola");
	const card = nextCard();

	review(card, "again");

	expect(anche.nextCard()).toBeNull();
	expect(dueCounts(deckId)).toEqual({ new: 0, learning: 1, review: 0 });

	wait(card.dueAfter.again.getTime() - clock.getTime());
	expect(nextCard().id).toBe(card.id);
});

test("a card rated easy leaves today's queue and returns on the previewed day", () => {
	const deckId = createDeck("Spanish");
	addBasicNote(deckId, "hola");
	const card = nextCard();

	review(card, "easy");

	expect(card.dueAfter.easy.getTime() - clock.getTime()).toBeGreaterThan(DAY);
	expect(anche.nextCard()).toBeNull();
	expect(dueCounts(deckId)).toEqual({ new: 0, learning: 0, review: 0 });

	wait(card.dueAfter.easy.getTime() - clock.getTime());
	expect(nextCard().id).toBe(card.id);
	expect(dueCounts(deckId)).toEqual({ new: 0, learning: 0, review: 1 });
});

test("a review due later in the study day can be studied from the start of that day", () => {
	const deckId = createDeck("Spanish");
	addBasicNote(deckId, "hola");
	const card = nextCard();
	review(card, "easy");
	const due = card.dueAfter.easy;

	clock = new Date(due.getFullYear(), due.getMonth(), due.getDate(), 4, 0, 1);
	if (clock > due) clock = new Date(clock.getTime() - DAY);
	// Now the clock is just after the 04:00 rollover of the study day that contains the due time.

	expect(clock.getTime()).toBeLessThan(due.getTime());
	expect(nextCard().id).toBe(card.id);
});

test("learning cards come before reviews, and reviews before new cards", () => {
	const reviews = createDeck("Reviews");
	const learning = createDeck("Learning");
	const fresh = createDeck("Fresh");

	addBasicNote(reviews, "review me");
	const reviewCard = nextCard(reviews);
	review(reviewCard, "easy");
	wait(reviewCard.dueAfter.easy.getTime() - clock.getTime());

	addBasicNote(learning, "learn me");
	const learningCard = nextCard(learning);
	review(learningCard, "again");
	wait(learningCard.dueAfter.again.getTime() - clock.getTime());

	addBasicNote(fresh, "new");

	const order: string[] = [];
	for (let card = anche.nextCard(); card !== null; card = anche.nextCard()) {
		order.push(card.question);
		review(card, "easy");
	}
	expect(order).toEqual(["learn me", "review me", "new"]);
});

test("studying one deck offers only that deck's cards", () => {
	const spanish = createDeck("Spanish");
	const anatomy = createDeck("Anatomy");
	addBasicNote(spanish, "hola");
	addBasicNote(anatomy, "femur");

	expect(nextCard(anatomy).question).toBe("femur");
	review(nextCard(anatomy), "easy");

	expect(anche.nextCard(anatomy)).toBeNull();
	expect(nextCard().question).toBe("hola");
});

test("undoing a review puts the card back as it was", () => {
	const deckId = createDeck("Spanish");
	addBasicNote(deckId, "hola");
	const before = nextCard();
	review(before, "easy");

	const result = anche.undo();

	expect(result).toEqual({ kind: "undone", summary: "Review card as easy" });
	expect(nextCard()).toEqual(before);
	expect(dueCounts(deckId)).toEqual({ new: 1, learning: 0, review: 0 });
});

test("editing a note keeps the schedule of a card that survives the edit", () => {
	const deckId = createDeck("Geography");
	anche.execute({ kind: "addNote", deckId, content: { kind: "cloze", text: "{{c1::Paris}} is in {{c2::France}}." } });
	const first = nextCard();
	review(first, "easy");

	anche.execute({ kind: "editNote", noteId: first.noteId, content: { kind: "cloze", text: "{{c1::Paris}} is in {{c3::Europe}}." } });

	expect(dueCounts(deckId)).toEqual({ new: 1, learning: 0, review: 0 });
	expect(nextCard().ordinal).toBe(3);
});

test("reviewing a card that does not exist is rejected", () => {
	const result = anche.execute({ kind: "reviewCard", cardId: "missing", rating: "good" });

	expect(result).toMatchObject({ kind: "rejected", reason: { kind: "cardNotFound" } });
});

test("a rating outside the four grades is rejected", () => {
	const deckId = createDeck("Spanish");
	addBasicNote(deckId, "hola");

	// The cast stands in for data from outside the program, such as a model's grade.
	const result = anche.execute({ kind: "reviewCard", cardId: nextCard().id, rating: "perfect" as Rating });

	expect(result).toMatchObject({ kind: "rejected", reason: { kind: "invalidCommand" } });
	expect(dueCounts(deckId)).toEqual({ new: 1, learning: 0, review: 0 });
});
