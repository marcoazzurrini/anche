/**
 * The messages between the window and the main process.
 *
 * The main process owns the collection. The window asks it to read or change
 * data through these requests and never touches the database itself.
 */
import type { CommandInput, CommandResult, DeckId, DeckSummary, Rating, StudyCard, UndoResult } from "@anche/core";
import type { RPCSchema } from "electrobun/main";

/** A study card as it crosses to the window: dates travel as milliseconds since the Unix epoch. */
export type StudyCardMessage = Omit<StudyCard, "dueAfter"> & { dueAfter: Record<Rating, number> };

export type AncheRPC = {
	bun: RPCSchema<{
		requests: {
			decks: { params: Record<string, never>; response: DeckSummary[] };
			nextCard: { params: { deckId: DeckId | null }; response: StudyCardMessage | null };
			execute: { params: CommandInput; response: CommandResult };
			undo: { params: Record<string, never>; response: UndoResult };
		};
		messages: Record<string, never>;
	}>;
	webview: RPCSchema<{
		requests: Record<string, never>;
		messages: Record<string, never>;
	}>;
};
