/**
 * The messages between the window and the main process.
 *
 * The main process owns the collection. The window asks it to read or change
 * data through these requests and never touches the database itself.
 *
 * Dates travel as milliseconds since the Unix epoch. Deck identifiers that the
 * window takes from a URL travel as plain strings and are validated by the
 * main process.
 */
import type {
	Anche,
	CardView,
	CommandInput,
	CommandResult,
	DeckId,
	DeckOverview,
	DeckSummary,
	NoteView,
	Rating,
	StudyCard,
	UndoResult,
} from "@anche/core";
import type { RPCSchema } from "electrobun/main";

export type StudyCardMessage = Omit<StudyCard, "dueAfter"> & { dueAfter: Record<Rating, number> };

export type DeckOverviewMessage = Omit<DeckOverview, "recentlyAdded"> & {
	recentlyAdded: (CardView & { addedAt: number })[];
};

export type ArchivePreview =
	| null
	| { error: string }
	| {
			id: string;
			duplicates: number;
			media: number;
			suspended: number;
			cards: number;
			decks: string[];
			reviews: number;
			sample: { question: string; answer: string }[];
	  };
export type Feedback = { rating: "again" | "hard" | "good" | null; reason: string; model: string };
export type VoiceResult = { error: string } | { text: string };
export type VisibleCard = {
	id: string;
	deck: string;
	question: string;
	answer?: string;
	response?: string;
	feedback?: Feedback;
};
export type ChatInput = { id: string; prompt: string; card: VisibleCard | null };
export type ChatTitle = { id: string; title: string };
export type Reply = { message: string; cards: { front: string; back: string }[] };
export type ReviewSnapshot = {
	deckId: string;
	cardId: string;
	draft: string;
	shown: boolean;
	feedback: Feedback | null;
	at: number;
	answers: Rating[];
};
export type Checkpoint = { path: string; review: ReviewSnapshot | null };
export type AncheRPC = {
	bun: RPCSchema<{
		requests: {
			resume: { params: Record<string, never>; response: Checkpoint | null };
			appVersion: { params: Record<string, never>; response: string };
			media: { params: { key: string }; response: string | null };
			previewArchive: { params: Record<string, never>; response: ArchivePreview };
			confirmArchive: { params: { id: string }; response: boolean };
			statistics: { params: { deckId: string | null; days: number }; response: ReturnType<Anche["statistics"]> };
			reviews: { params: Record<string, never>; response: { at: number; rating: Rating }[] };
			retention: { params: { percent?: number }; response: number };
			chats: { params: Record<string, never>; response: ChatTitle[] };
			transcript: { params: { id: string }; response: string[] };
			ask: { params: ChatInput; response: Reply };
			voice: { params: { action: "start" | "stop" | "cancel"; id: string }; response: VoiceResult };
			grader: { params: Record<string, never>; response: string };
			grade: { params: { cardId: string; answer: string; deckId: string }; response: Feedback };
			decks: { params: Record<string, never>; response: DeckSummary[] };
			/** Empty when the deck does not exist. */
			notes: { params: { deckId: string }; response: NoteView[] };
			/** Null when the deck does not exist. */
			deckOverview: { params: { deckId: string }; response: DeckOverviewMessage | null };
			/** Reviewed cards that fall due on each of the next `days` study days, today first. Null counts every deck. */
			forecast: { params: { deckId: string | null; days: number }; response: number[] };
			nextCard: { params: { deckId: DeckId | null }; response: StudyCardMessage | null };
			execute: { params: Exclude<CommandInput, { kind: "importAnki" }>; response: CommandResult };
			undo: { params: Record<string, never>; response: UndoResult };
		};
		messages: Record<string, never>;
	}>;
	webview: RPCSchema<{
		requests: { checkpoint: { params: Record<string, never>; response: Checkpoint | null } };
		messages: Record<string, never>;
	}>;
};
