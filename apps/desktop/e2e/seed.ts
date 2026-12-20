/**
 * A collection in the middle of real use, for screens that need cards in
 * every state. The comments say what each note becomes, so tests can state
 * the counts they expect.
 */
import type { Seed } from "../src/bun/seed.ts";

const TWO_HOURS_AGO = 2 / 24;

export const STUDIED_COLLECTION = {
	decks: [
		{
			name: "Spanish",
			notes: [
				// Learned long ago with a long interval that has now run out: mature, due.
				{ front: "yacer", back: "to lie down", addedDaysAgo: 90, reviews: [{ daysAgo: 90, rating: "easy" }] },
				// Forgotten once, learned again the next day: young, due, one lapse.
				{
					front: "caber",
					back: "to fit",
					addedDaysAgo: 60,
					reviews: [
						{ daysAgo: 60, rating: "good" },
						{ daysAgo: 50, rating: "again" },
						{ daysAgo: 49, rating: "good" },
					],
				},
				// Reviewed once a month ago with an interval of a few days: young, due.
				{ front: "erguir", back: "to straighten up", addedDaysAgo: 30, reviews: [{ daysAgo: 30, rating: "good" }] },
				{ front: "asir", back: "to seize", addedDaysAgo: 30, reviews: [{ daysAgo: 30, rating: "good" }] },
				// Reviewed yesterday: young, due in a few days.
				{ front: "satisfacer", back: "to satisfy", addedDaysAgo: 1.5, reviews: [{ daysAgo: 1, rating: "good" }] },
				// Answered wrong a moment ago: in a learning step that ends today.
				{ front: "prever", back: "to foresee", addedDaysAgo: 1, reviews: [{ daysAgo: 0, rating: "again" }] },
				// Never reviewed: new.
				{ front: "deshacer", back: "to undo", addedDaysAgo: TWO_HOURS_AGO },
				{ front: "bendecir", back: "to bless", addedDaysAgo: TWO_HOURS_AGO },
			],
		},
		{
			name: "World capitals",
			// Learned three days ago with a long interval: mature, not due for weeks.
			notes: [{ front: "France", back: "Paris", addedDaysAgo: 3, reviews: [{ daysAgo: 3, rating: "easy" }] }],
		},
		{ name: "Music theory", notes: [] },
	],
} satisfies Seed;
