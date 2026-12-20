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

test("the forecast counts reviewed cards on the study day they fall due, and never new cards", () => {
	const deckId = createDeck("Spanish");
	addBasicNote(deckId, "hola");
	addBasicNote(deckId, "adiós");
	addBasicNote(deckId, "gracias");
	review(nextCard(), "again");
	review(nextCard(), "good");

	const forecast = anche.forecast({ days: 30 });

	expect(forecast).toHaveLength(30);
	expect(forecast.reduce((total, cards) => total + cards, 0)).toBe(2);
	// The card answered "again" is in a learning step that ends today.
	expect(forecast[0]).toBe(1);
	expect(anche.forecast({ deckId: createDeck("Empty"), days: 30 })).toEqual(Array.from({ length: 30 }, () => 0));
	expect(anche.forecast({ days: 0 })).toEqual([]);
});

test("a review that falls due moves to today in the forecast and stays there while overdue", () => {
	const deckId = createDeck("Spanish");
	addBasicNote(deckId, "hola");
	review(nextCard(), "easy");
	const dueDay = anche.forecast({ deckId, days: 365 }).findIndex((cards) => cards === 1);
	expect(dueDay).toBeGreaterThan(0);

	wait(dueDay * DAY);
	expect(anche.forecast({ deckId, days: 365 })[0]).toBe(1);
	expect(dueCounts(deckId)).toEqual({ new: 0, learning: 0, review: 1 });

	wait(3 * DAY);
	expect(anche.forecast({ deckId, days: 365 })[0]).toBe(1);
});

test("a deck overview sorts cards into new, young and mature", () => {
	const deckId = createDeck("Spanish");
	addBasicNote(deckId, "hola");
	addBasicNote(deckId, "adiós");
	addBasicNote(deckId, "gracias");
	// "Good" on a new card sets an interval of a few days: reviewed, but not yet mature.
	review(nextCard(), "good");
	expect(anche.deckOverview(deckId)?.maturity).toEqual({ new: 2, young: 1, mature: 0 });

	// "Easy" on the due review lengthens the interval past 21 days.
	wait(10 * DAY);
	const due = nextCard();
	expect(due.question).toBe("hola");
	review(due, "easy");

	const overview = anche.deckOverview(deckId);
	expect(overview?.maturity).toEqual({ new: 2, young: 0, mature: 1 });
	expect(overview?.deck).toEqual(anche.decks()[0]);
});

test("a deck overview lists the newest notes first and counts the cards added this week", () => {
	const deckId = createDeck("Spanish");
	addBasicNote(deckId, "old");
	wait(8 * DAY);
	const addedSecond = new Date(clock);
	addBasicNote(deckId, "newer");
	wait(MINUTE);
	addBasicNote(deckId, "newest");

	const overview = anche.deckOverview(deckId);

	expect(overview?.cardsAddedThisWeek).toBe(2);
	expect(overview?.recentlyAdded.map((card) => card.question)).toEqual(["newest", "newer", "old"]);
	expect(overview?.recentlyAdded[1]?.addedAt).toEqual(addedSecond);
});

test("a deck overview shows at most the six newest notes", () => {
	const deckId = createDeck("Spanish");
	for (let index = 1; index <= 8; index += 1) {
		addBasicNote(deckId, `word ${index}`);
		wait(MINUTE);
	}

	expect(anche.deckOverview(deckId)?.recentlyAdded.map((card) => card.question)).toEqual([
		"word 8",
		"word 7",
		"word 6",
		"word 5",
		"word 4",
		"word 3",
	]);
});

test("a deck overview ranks forgotten cards by how often they were forgotten", () => {
	const deckId = createDeck("Spanish");
	addBasicNote(deckId, "never forgotten");
	addBasicNote(deckId, "forgotten once");
	addBasicNote(deckId, "forgotten twice");
	const reviewEverythingDue = (rate: (card: StudyCard) => Rating) => {
		for (let card = anche.nextCard(); card !== null; card = anche.nextCard()) review(card, rate(card));
	};
	/** Forgets the card on a later day, then learns it again the day after. */
	const forget = (question: string) => {
		wait(36_500 * DAY);
		reviewEverythingDue((card) => (card.question === question ? "again" : "easy"));
		wait(DAY);
		reviewEverythingDue(() => "easy");
	};
	reviewEverythingDue(() => "easy");
	forget("forgotten once");
	forget("forgotten twice");
	forget("forgotten twice");

	expect(anche.deckOverview(deckId)?.hardestCards.map(({ question, lapses }) => ({ question, lapses }))).toEqual([
		{ question: "forgotten twice", lapses: 2 },
		{ question: "forgotten once", lapses: 1 },
	]);
});

test("a deck that does not exist has no overview", () => {
	const deckId = createDeck("Spanish");
	anche.execute({ kind: "deleteDeck", deckId });

	expect(anche.deckOverview(deckId)).toBeNull();
});
