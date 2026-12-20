/**
 * Test-only: fills a new collection with decks, notes and past reviews.
 *
 * End-to-end tests need screens with cards that are due, learned and
 * forgotten, which would take weeks of real use to produce. A test names a
 * JSON file in ANCHE_SEED_FILE and the app applies it at startup. Everything
 * goes through core commands with a clock set in the past, so seeded data is
 * exactly what real use would have stored. The app itself never sets the
 * variable.
 */
import { readFileSync } from "node:fs";
import { type CommandInput, type CommandResult, Rating, openAnche } from "@anche/core";
import { z } from "zod";

const DAY_MS = 24 * 60 * 60 * 1000;

const Seed = z.object({
	decks: z.array(
		z.object({
			name: z.string(),
			notes: z.array(
				z.object({
					front: z.string(),
					back: z.string(),
					/** How long ago the note was added. Defaults to now. */
					addedDaysAgo: z.number().nonnegative().default(0),
					/** Reviews of the note's card, oldest first. */
					reviews: z.array(z.object({ daysAgo: z.number().nonnegative(), rating: Rating })).default([]),
				}),
			),
		}),
	),
});

/** The shape of a seed file. */
export type Seed = z.input<typeof Seed>;

/** Applies the seed file to the collection at `path`. Throws when a command is rejected. */
export function seedCollection({ path, seedFile }: { path: string; seedFile: string }): void {
	const seed = Seed.parse(JSON.parse(readFileSync(seedFile, "utf8")));
	const startedAt = Date.now();
	let clock = new Date(startedAt);
	const anche = openAnche({ path, now: () => clock });
	const execute = (command: CommandInput): Extract<CommandResult, { kind: "applied" }> => {
		const result = anche.execute(command);
		if (result.kind !== "applied") {
			throw new Error(`The seed command ${JSON.stringify(command)} was rejected: ${JSON.stringify(result)}`);
		}
		return result;
	};

	try {
		for (const deck of seed.decks) {
			const created = execute({ kind: "createDeck", name: deck.name });
			if (created.created?.kind !== "deck") throw new Error(`Creating the seeded deck ${deck.name} returned no deck`);
			const deckId = created.created.id;
			for (const note of deck.notes) {
				clock = new Date(startedAt - note.addedDaysAgo * DAY_MS);
				execute({ kind: "addNote", deckId, content: { kind: "basic", front: note.front, back: note.back } });
				const cardId = anche.notes(deckId).at(-1)?.cards[0]?.id;
				if (cardId === undefined) throw new Error(`The seeded note ${note.front} has no card`);
				for (const review of note.reviews) {
					clock = new Date(startedAt - review.daysAgo * DAY_MS);
					execute({ kind: "reviewCard", cardId, rating: review.rating });
				}
				clock = new Date(startedAt);
			}
		}
	} finally {
		anche.close();
	}
}
