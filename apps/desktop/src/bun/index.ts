import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DeckId, openAnche } from "@anche/core";
import { BrowserView, BrowserWindow, Utils } from "electrobun/main";
import type { AncheRPC } from "../shared/rpc.ts";
import { seedCollection } from "./seed.ts";

// Tests set ANCHE_DATA_DIR so that they never touch the user's real collection.
const dataDirectory = process.env["ANCHE_DATA_DIR"] ?? Utils.paths.userData;
mkdirSync(dataDirectory, { recursive: true });
const collectionPath = join(dataDirectory, "collection.db");

// Test-only, see seed.ts.
const seedFile = process.env["ANCHE_SEED_FILE"];
if (seedFile !== undefined) {
	seedCollection({ path: collectionPath, seedFile });
}

const anche = openAnche({ path: collectionPath });

const rpc = BrowserView.defineRPC<AncheRPC>({
	handlers: {
		requests: {
			decks: () => anche.decks(),
			notes: ({ deckId }) => anche.notes(DeckId.parse(deckId)),
			deckOverview: ({ deckId }) => {
				const overview = anche.deckOverview(DeckId.parse(deckId));
				if (overview === null) return null;
				return {
					...overview,
					recentlyAdded: overview.recentlyAdded.map((card) => ({ ...card, addedAt: card.addedAt.getTime() })),
				};
			},
			forecast: ({ deckId, days }) =>
				anche.forecast({ ...(deckId === null ? {} : { deckId: DeckId.parse(deckId) }), days }),
			nextCard: ({ deckId }) => {
				const card = anche.nextCard(deckId ?? undefined);
				if (card === null) return null;
				const { again, hard, good, easy } = card.dueAfter;
				return {
					...card,
					dueAfter: { again: again.getTime(), hard: hard.getTime(), good: good.getTime(), easy: easy.getTime() },
				};
			},
			execute: (command) => anche.execute(command),
			undo: () => anche.undo(),
		},
		messages: {},
	},
});

// Constructing a BrowserWindow opens it; the app needs no reference to it yet.
// oxlint-disable-next-line no-new
new BrowserWindow({
	title: "Anche",
	url: "views://mainview/index.html",
	titleBarStyle: "hiddenInset",
	frame: { width: 1280, height: 800, x: 120, y: 80 },
	rpc,
});
