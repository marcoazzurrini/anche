/**
 * What a note says, and the cards it produces.
 *
 * A basic note is one question and one answer. A cloze note is a passage with
 * numbered deletions in Anki's syntax: `{{c1::Paris}}` or, with a hint,
 * `{{c1::Paris::a city}}`. Each distinct number produces one card that hides
 * every deletion with that number.
 */
import { z } from "zod";

const CLOZE_PATTERN = /\{\{c(\d+)::(.*?)(?:::(.*?))?\}\}/gs;
const HIDDEN_PLACEHOLDER = "[...]";

const NonBlankText = z.string().refine((text) => text.trim() !== "", "must not be blank");

export const NoteContent = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("basic"), extra: z.string().optional(), front: NonBlankText, back: NonBlankText }),
	z.object({
		kind: z.literal("cloze"),
		extra: z.string().optional(),
		text: z.string().refine((text) => clozeNumbers(text).length > 0, "must contain a deletion such as {{c1::answer}}"),
	}),
]);
export type NoteContent = z.infer<typeof NoteContent>;

/** The two sides of one card, as plain text. */
export type CardFace = {
	/** Stable within the note: 0 for a basic note, the deletion number for a cloze note. */
	ordinal: number;
	question: string;
	answer: string;
};

function clozeNumbers(text: string): number[] {
	const numbers = new Set<number>();
	for (const match of text.matchAll(CLOZE_PATTERN)) {
		numbers.add(Number(match[1]));
	}
	return [...numbers].toSorted((a, b) => a - b);
}

function renderCloze({ text, hiddenNumber }: { text: string; hiddenNumber: number | null }): string {
	return text.replace(CLOZE_PATTERN, (_match, number: string, answer: string, hint: string | undefined) => {
		if (Number(number) !== hiddenNumber) return answer;
		return hint === undefined ? HIDDEN_PLACEHOLDER : `[${hint}]`;
	});
}

/** Returns the cards that a note produces, ordered by ordinal. Never empty for valid content. */
export function cardFaces(content: NoteContent): CardFace[] {
	switch (content.kind) {
		case "basic":
			return [
				{ ordinal: 0, question: content.front, answer: [content.back, content.extra].filter(Boolean).join("\n\n") },
			];
		case "cloze": {
			const answer = [renderCloze({ text: content.text, hiddenNumber: null }), content.extra]
				.filter(Boolean)
				.join("\n\n");
			return clozeNumbers(content.text).map((number) => ({
				ordinal: number,
				question: renderCloze({ text: content.text, hiddenNumber: number }),
				answer,
			}));
		}
		default: {
			const _exhaustive: never = content;
			return _exhaustive;
		}
	}
}
