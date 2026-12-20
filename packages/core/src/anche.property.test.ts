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
import { type Anche, type CommandInput, IN_MEMORY, openAnche } from "./index.ts";

type Step =
	| { kind: "createDeck"; name: string }
	| { kind: "renameDeck"; deck: number; name: string }
	| { kind: "deleteDeck"; deck: number }
	| { kind: "addNote"; deck: number; content: NoteContentInput }
	| { kind: "editNote"; deck: number; note: number; content: NoteContentInput }
	| { kind: "deleteNote"; deck: number; note: number };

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
);

function toCommand(anche: Anche, generated: Step): CommandInput {
	if (generated.kind === "createDeck") return generated;

	const deck = anche.decks()[generated.deck];
	const deckId = deck?.id ?? UNKNOWN_ID;
	switch (generated.kind) {
		case "renameDeck":
			return { kind: "renameDeck", deckId, name: generated.name };
		case "deleteDeck":
			return { kind: "deleteDeck", deckId };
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

/** Everything a user can observe about the collection. */
function snapshot(anche: Anche) {
	return anche.decks().map((deck) => ({ deck, notes: anche.notes(deck.id) }));
}

function withCollection(run: (anche: Anche) => void): void {
	const anche = openAnche({ path: IN_MEMORY });
	try {
		run(anche);
	} finally {
		anche.close();
	}
}

test("undoing every applied command restores each earlier state, back to an empty collection", () => {
	fc.assert(
		fc.property(fc.array(step, { maxLength: 25 }), (steps) => {
			withCollection((anche) => {
				const statesBeforeEachAppliedCommand = [];
				for (const generated of steps) {
					const before = snapshot(anche);
					const result = anche.execute(toCommand(anche, generated));
					if (result.kind === "applied") {
						statesBeforeEachAppliedCommand.push(before);
					} else {
						expect(snapshot(anche)).toEqual(before);
					}
				}

				for (const expected of statesBeforeEachAppliedCommand.toReversed()) {
					expect(anche.undo().kind).toBe("undone");
					expect(snapshot(anche)).toEqual(expected);
				}
				expect(anche.undo()).toEqual({ kind: "nothingToUndo" });
				expect(snapshot(anche)).toEqual([]);
			});
		}),
	);
});

test("deck counts always match the notes and cards that the deck lists", () => {
	fc.assert(
		fc.property(fc.array(step, { maxLength: 25 }), (steps) => {
			withCollection((anche) => {
				for (const generated of steps) {
					anche.execute(toCommand(anche, generated));
					for (const { deck, notes } of snapshot(anche)) {
						expect(deck.noteCount).toBe(notes.length);
						expect(deck.cardCount).toBe(notes.reduce((total, note) => total + note.cards.length, 0));
						expect(notes.every((note) => note.cards.length > 0)).toBe(true);
					}
				}
			});
		}),
	);
});

test("any input at all is either applied or rejected, and never throws", () => {
	fc.assert(
		fc.property(fc.anything(), (input) => {
			withCollection((anche) => {
				// The cast stands in for data from outside the program, such as an agent tool call.
				const result = anche.execute(input as CommandInput);

				expect(["applied", "rejected"]).toContain(result.kind);
			});
		}),
	);
});
