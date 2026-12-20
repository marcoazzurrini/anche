import { archives } from "./archive.ts";
import { monitor } from "./monitor.ts";
import { ask, grade } from "./models.ts";
import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DeckId, openAnche } from "@anche/core";
import { BrowserView, BrowserWindow, Updater, Utils } from "electrobun/main";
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

const observe = monitor(dataDirectory);
const preferences = join(dataDirectory, "retention");
let percent = existsSync(preferences) ? Number(readFileSync(preferences, "utf8")) : 90;
if (!Number.isInteger(percent) || percent < 80 || percent > 97) percent = 90;
await anche.setRetention(percent);
const rpc = BrowserView.defineRPC<AncheRPC>({
	handlers: {
		requests: {
			...archives(anche),
			appVersion: () => Updater.localInfo.version(),
			reviews: () => anche.reviews(),
			retention: async (input) => {
				if (input.percent !== undefined) {
					await anche.setRetention(input.percent);
					percent = input.percent;
					writeFileSync(preferences, String(percent));
				}
				return percent;
			},
			ask: ({ prompt }) => observe("agent", () => ask(prompt)),
			grade: ({ cardId, answer, deckId }) => {
				const card = anche.nextCard(DeckId.parse(deckId));
				return card?.id === cardId
					? observe("grade", () => grade(card.question, card.answer, answer))
					: "Card changed. Grade yourself.";
			},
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
			execute: (command) => observe("command", () => anche.execute(command)),
			undo: () => observe("undo", () => anche.undo()),
		},
		messages: {},
	},
});

// Start hidden rather than hiding after creation, so a test never flashes or takes focus.
const hidden = process.env["ANCHE_E2E_HIDDEN"] === "1";
// oxlint-disable-next-line no-new
new BrowserWindow({
	title: "Anche",
	hidden,
	activate: !hidden,
	url: "views://mainview/index.html",
	titleBarStyle: "hiddenInset",
	frame: { width: 1280, height: 800, x: 120, y: 80 },
	rpc,
});
