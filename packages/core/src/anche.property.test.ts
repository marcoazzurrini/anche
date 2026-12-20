/**
 * Property-based tests: rules that must hold for any sequence of commands.
 *
 * A step describes a command without real identifiers. It picks its target by
 * position among the decks and notes that exist when the step runs, so a
 * generated sequence stays meaningful as the collection changes. A step whose
 * target does not exist sends an unknown identifier, which exercises rejection.
 */
import { expect, test } from "bun:test";
import * as fc from "fast-check";
import { type Anche, type CommandInput, IN_MEMORY, Rating, openAnche } from "./index.ts";

type Step =
	| { kind: "createDeck"; name: string }
	| { kind: "renameDeck"; deck: number; name: string }
	| { kind: "deleteDeck"; deck: number }
	| { kind: "addNotes"; deck: number; notes: NoteContentInput[] }
	| { kind: "deleteNotes"; deck: number }
	| { kind: "addNote"; deck: number; content: NoteContentInput }
	| { kind: "editNote"; deck: number; note: number; content: NoteContentInput }
	| { kind: "deleteNote"; deck: number; note: number }
	| { kind: "reviewNextCard"; rating: Rating }
	| { kind: "wait"; minutes: number };

type NoteContentInput = Extract<CommandInput, { kind: "addNote" }>["content"];

const UNKNOWN_ID = "unknown";

const text = fc.string({ maxLength: 12 });
const position = fc.nat({ max: 5 });

const clozeText = fc
	.array(fc.tuple(fc.integer({ min: 1, max: 4 }), fc.stringMatching(/^[a-z ]{0,6}$/)), { maxLength: 4 })
	.map((deletions) => deletions.map(([number, answer]) => `x {{c${number}::${answer}}}`).join(" "));

const content: fc.Arbitrary<NoteContentInput> = fc.oneof(
	fc.record({ kind: fc.constant("basic" as const), front: text, back: text }),
	fc.record({ kind: fc.constant("cloze" as const), text: clozeText }),
);

const step: fc.Arbitrary<Step> = fc.oneof(
	fc.record({ kind: fc.constant("createDeck" as const), name: text }),
	fc.record({ kind: fc.constant("renameDeck" as const), deck: position, name: text }),
	fc.record({ kind: fc.constant("deleteDeck" as const), deck: position }),
	fc.record({ kind: fc.constant("addNote" as const), deck: position, content }),
	fc.record({ kind: fc.constant("editNote" as const), deck: position, note: position, content }),
	fc.record({ kind: fc.constant("deleteNote" as const), deck: position, note: position }),
	fc.record({ kind: fc.constant("reviewNextCard" as const), rating: fc.constantFrom(...Rating.options) }),
	// Up to three days, so sequences cross learning steps and study-day boundaries.
	fc.record({ kind: fc.constant("wait" as const), minutes: fc.integer({ min: 1, max: 3 * 24 * 60 }) }),
);

function toCommand(anche: Anche, generated: Exclude<Step, { kind: "wait" }>): CommandInput {
	if (generated.kind === "createDeck") return generated;
	if (generated.kind === "reviewNextCard") {
		return { kind: "reviewCard", cardId: anche.nextCard()?.id ?? UNKNOWN_ID, rating: generated.rating };
	}

	const deck = anche.decks()[generated.deck];
	const deckId = deck?.id ?? UNKNOWN_ID;
	switch (generated.kind) {
		case "renameDeck":
			return { kind: "renameDeck", deckId, name: generated.name };
		case "deleteDeck":
			return { kind: "deleteDeck", deckId };
		case "addNotes":
			return { kind: "addNotes", deckId, notes: generated.notes };
		case "deleteNotes":
			return { kind: "deleteNotes", ids: deck ? anche.notes(deck.id).map((n) => n.id) : [] };
		case "addNote":
			return { kind: "addNote", deckId, content: generated.content };
		case "editNote":
		case "deleteNote": {
			const note = deck === undefined ? undefined : anche.notes(deck.id)[generated.note];
			const noteId = note?.id ?? UNKNOWN_ID;
			return generated.kind === "editNote"
				? { kind: "editNote", noteId, content: generated.content }
				: { kind: "deleteNote", noteId };
		}
		default: {
			const _exhaustive: never = generated;
			return _exhaustive;
		}
	}
}

/** Everything a user can observe about the collection at the current time. */
function snapshot(anche: Anche) {
	return {
		reviews: anche.reviews(),
		decks: anche.decks().map((deck) => ({ deck, notes: anche.notes(deck.id) })),
		nextCard: anche.nextCard(),
	};
}

const START = new Date(2026, 0, 5, 9, 0, 0);
const MINUTE = 60_000;

type Collection = { anche: Anche; clock: { now: Date } };

function withCollection(run: (collection: Collection) => void): void {
	const clock = { now: new Date(START) };
	const anche = openAnche({ path: IN_MEMORY, now: () => new Date(clock.now) });
	try {
		run({ anche, clock });
	} finally {
		anche.close();
	}
}

/** Runs one step. Returns true when it applied a command. */
function runStep({ anche, clock }: Collection, generated: Step): boolean {
	if (generated.kind === "wait") {
		clock.now = new Date(clock.now.getTime() + generated.minutes * MINUTE);
		return false;
	}
	return anche.execute(toCommand(anche, generated)).kind === "applied";
}

const steps = fc.array(step, { maxLength: 30 });

test("undoing every applied command restores each earlier state, back to an empty collection", () => {
	fc.assert(
		fc.property(steps, (generatedSteps) => {
			withCollection((collection) => {
				const { anche, clock } = collection;
				const statesBeforeEachAppliedCommand = [];
				for (const generated of generatedSteps) {
					const before = { at: clock.now, state: snapshot(anche) };
					if (runStep(collection, generated)) {
						statesBeforeEachAppliedCommand.push(before);
					} else if (generated.kind !== "wait") {
						expect(snapshot(anche)).toEqual(before.state);
					}
				}

				for (const expected of statesBeforeEachAppliedCommand.toReversed()) {
					expect(anche.undo().kind).toBe("undone");
					// What is due depends on the time, so compare at the time the state was recorded.
					clock.now = expected.at;
					expect(snapshot(anche)).toEqual(expected.state);
				}
				expect(anche.undo()).toEqual({ kind: "nothingToUndo" });
				expect(anche.decks()).toEqual([]);
			});
		}),
	);
});

test("deck counts always match the notes and cards that the deck lists", () => {
	fc.assert(
		fc.property(steps, (generatedSteps) => {
			withCollection((collection) => {
				for (const generated of generatedSteps) {
					runStep(collection, generated);
					for (const { deck, notes } of snapshot(collection.anche).decks) {
						const cardCount = notes.reduce((total, note) => total + note.cards.length, 0);
						expect(deck.noteCount).toBe(notes.length);
						expect(deck.cardCount).toBe(cardCount);
						expect(notes.every((note) => note.cards.length > 0)).toBe(true);
						expect(deck.due.new + deck.due.learning + deck.due.review).toBeLessThanOrEqual(cardCount);
					}
				}
			});
		}),
	);
});

test("a deck overview and the forecast always agree with the deck's counts", () => {
	fc.assert(
		fc.property(steps, (generatedSteps) => {
			withCollection((collection) => {
				const { anche } = collection;
				for (const generated of generatedSteps) {
					runStep(collection, generated);
					let dueTodayInAllDecks = 0;
					for (const deck of anche.decks()) {
						const overview = anche.deckOverview(deck.id);
						if (overview === null) throw new Error(`Deck ${deck.id} is listed but has no overview`);
						const { maturity } = overview;
						expect(overview.deck).toEqual(deck);
						expect(maturity.new + maturity.young + maturity.mature).toBe(deck.cardCount);
						expect(maturity.new).toBe(deck.due.new);
						expect(overview.cardsAddedThisWeek).toBeLessThanOrEqual(deck.cardCount);
						expect(overview.recentlyAdded).toHaveLength(Math.min(deck.noteCount, 6));
						expect(overview.hardestCards.every((card) => card.lapses > 0)).toBe(true);

						const forecast = anche.forecast({ deckId: deck.id, days: 30 });
						expect(forecast[0]).toBe(deck.due.learning + deck.due.review);
						expect(forecast.reduce((total, cards) => total + cards, 0)).toBeLessThanOrEqual(
							maturity.young + maturity.mature,
						);
						dueTodayInAllDecks += deck.due.learning + deck.due.review;
					}
					expect(anche.forecast({ days: 30 })[0]).toBe(dueTodayInAllDecks);
				}
			});
		}),
	);
});

test("a card is offered exactly when some deck reports a card that can be studied now", () => {
	fc.assert(
		fc.property(steps, (generatedSteps) => {
			withCollection((collection) => {
				const { anche } = collection;
				for (const generated of generatedSteps) {
					runStep(collection, generated);
					const decks = anche.decks();
					const offered = anche.nextCard();

					// New and review cards counted as due can always be studied now. Learning cards may be due later today.
					const certainlyStudyable = decks.some((deck) => deck.due.new + deck.due.review > 0);
					const possiblyStudyable = decks.some((deck) => deck.due.new + deck.due.learning + deck.due.review > 0);
					if (certainlyStudyable) expect(offered).not.toBeNull();
					if (!possiblyStudyable) expect(offered).toBeNull();
					if (offered !== null) {
						expect(decks.map((deck) => deck.id)).toContain(offered.deckId);
						expect(offered.dueAfter.again.getTime()).toBeGreaterThan(collection.clock.now.getTime());
						expect(offered.dueAfter.easy.getTime()).toBeGreaterThanOrEqual(offered.dueAfter.again.getTime());
					}
				}
			});
		}),
	);
});

test("any input at all is either applied or rejected, and never throws", () => {
	fc.assert(
		fc.property(fc.anything(), (input) => {
			withCollection(({ anche }) => {
				// The cast stands in for data from outside the program, such as an agent tool call.
				const result = anche.execute(input as CommandInput);

				expect(["applied", "rejected"]).toContain(result.kind);
			});
		}),
	);
});

test("a missing note rejects the whole batch and undo removes the imported group", () => {
	withCollection(({ anche }) => {
		anche.execute({ kind: "createDeck", name: "French" });
		const deck = anche.decks()[0];
		if (!deck) throw new Error("Missing deck");
		const result = anche.execute({
			kind: "addNotes",
			deckId: deck.id,
			notes: ["un", "deux"].map((front) => ({ kind: "basic", front, back: front })),
		});
		expect(result.kind).toBe("applied");
		const notes = anche.notes(deck.id);
		expect(notes).toHaveLength(2);
		expect(anche.execute({ kind: "deleteNotes", ids: [notes[0]?.id ?? "", crypto.randomUUID()] }).kind).toBe(
			"rejected",
		);
		expect(anche.notes(deck.id)).toEqual(notes);
		anche.undo();
		expect(anche.notes(deck.id)).toHaveLength(0);
	});
});
