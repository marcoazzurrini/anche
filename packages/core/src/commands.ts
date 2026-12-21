/**
 * Every change to the user's data is one of these commands.
 *
 * Commands are plain data, so the interface, the agent and tests all describe
 * an edit the same way and send it through `Anche.execute`.
 */
import { AnkiNotes } from "./anki.ts";
import { z } from "zod";
import { CardId, DeckId, NoteId } from "./ids.ts";
import { NoteContent } from "./note-content.ts";
import { Rating } from "./scheduling.ts";

const DeckName = z
	.string()
	.transform((name) => name.trim())
	.refine((name) => name !== "", "must not be blank");

export const Command = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("importAnki"), notes: AnkiNotes }),
	z.object({ kind: z.literal("groupDecks"), name: DeckName, ids: z.array(DeckId).min(2) }),
	z.object({ kind: z.literal("suspend"), cardId: CardId, suspended: z.boolean() }),
	z.object({ kind: z.literal("createDeck"), name: DeckName }),
	z.object({ kind: z.literal("renameDeck"), deckId: DeckId, name: DeckName }),
	/** Deletes the deck with all its notes and cards. */
	z.object({ kind: z.literal("deleteDeck"), deckId: DeckId }),
	z.object({ kind: z.literal("addNotes"), deckId: DeckId, notes: z.array(NoteContent).min(1).max(10000) }),
	z.object({ kind: z.literal("deleteNotes"), ids: z.array(NoteId).min(1) }),
	z.object({ kind: z.literal("addNote"), deckId: DeckId, tags: z.string().optional(), content: NoteContent }),
	/** Replaces the note content. Cards whose ordinal survives the edit keep their identity. */
	z.object({ kind: z.literal("editNote"), noteId: NoteId, tags: z.string().optional(), content: NoteContent }),
	z.object({ kind: z.literal("deleteNote"), noteId: NoteId }),
	/** Records how well the user recalled the card and schedules its next showing. */
	z.object({
		kind: z.literal("reviewCard"),
		cardId: CardId,
		rating: Rating,
		duration: z.number().int().min(0).max(3600000).optional(),
	}),
]);
export type Command = z.infer<typeof Command>;

/** A command as callers write it: identifiers are plain strings until `execute` validates them. */
export type CommandInput = z.input<typeof Command>;

/** Who asked for the change. Recorded with the change set. */
export type Origin = "user" | "agent";

export type Rejection =
	| { kind: "invalidCommand"; message: string }
	| { kind: "deckNotFound"; deckId: DeckId }
	| { kind: "noteNotFound"; noteId: NoteId }
	| { kind: "cardNotFound"; cardId: CardId };

export type CommandResult =
	| {
			kind: "applied";
			/** A short sentence that describes the change, such as "Delete deck Spanish". */
			summary: string;
			/** The thing the command created, or null when it created nothing. */
			created: { kind: "deck"; id: DeckId } | { kind: "note"; id: NoteId } | null;
	  }
	| { kind: "rejected"; reason: Rejection };
