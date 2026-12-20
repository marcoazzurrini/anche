import { z } from "zod";

/**
 * Identifiers are branded strings, so a deck id cannot be passed where a note
 * id is expected. A brand is only ever produced by parsing.
 */
export const DeckId = z.string().min(1).brand<"DeckId">();
export type DeckId = z.infer<typeof DeckId>;

export const NoteId = z.string().min(1).brand<"NoteId">();
export type NoteId = z.infer<typeof NoteId>;

export const CardId = z.string().min(1).brand<"CardId">();
export type CardId = z.infer<typeof CardId>;

/** Time-ordered, so rows created later sort later. */
function newId(): string {
	return Bun.randomUUIDv7();
}

export const newDeckId = (): DeckId => DeckId.parse(newId());
export const newNoteId = (): NoteId => NoteId.parse(newId());
export const newCardId = (): CardId => CardId.parse(newId());
