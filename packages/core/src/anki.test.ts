import { archive, start } from "./anki.fixture.ts";
import { expect, test } from "bun:test";

import { readAnki, openAnche, IN_MEMORY } from "./index.ts";

for (const modern of [false, true])
	test(
		"preserves due day, interval and review history and undoes the entire archive · " +
			(modern ? "compressed" : "legacy"),
		() => {
			let now = new Date(2026, 1, 28, 12);
			const anche = openAnche({ path: IN_MEMORY, now: () => now });
			try {
				const notes = readAnki(archive(modern));
				expect(anche.decks()).toEqual([]);
				expect(anche.execute({ kind: "importAnki", notes }).kind).toBe("applied");
				const deck = anche.decks()[0];
				if (!deck) throw new Error("Missing deck");
				expect(deck.name).toBe("Geography");
				expect(anche.deckOverview(deck.id)?.maturity.mature).toBe(1);
				expect(anche.reviews()).toEqual([{ at: start.getTime() + 86400000, rating: "good" }]);
				expect(anche.nextCard()).toBeNull();
				now = new Date(2026, 2, 1, 12);
				const card = anche.nextCard();
				expect(card?.answer).toBe("Rome");
				expect(anche.execute({ kind: "reviewCard", cardId: card?.id ?? "", rating: "good" }).kind).toBe("applied");
				expect(anche.reviews()).toHaveLength(2);
				anche.undo();
				anche.undo();
				expect(anche.decks()).toEqual([]);
				expect(anche.reviews()).toEqual([]);
			} finally {
				anche.close();
			}
		},
	);
test("suspended cards are preserved and invalid archives are rejected", () => {
	expect(readAnki(archive(true, -1))[0]?.sources[0]?.card.queue).toBe(-1);
	expect(() => readAnki(new Uint8Array(20))).toThrow();
});
