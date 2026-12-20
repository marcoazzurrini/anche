import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { openAnche } from "@anche/core";
import { BrowserView, BrowserWindow, Utils } from "electrobun/main";
import type { AncheRPC } from "../shared/rpc.ts";

// Tests set ANCHE_DATA_DIR so that they never touch the user's real collection.
const dataDirectory = process.env["ANCHE_DATA_DIR"] ?? Utils.paths.userData;
mkdirSync(dataDirectory, { recursive: true });
const anche = openAnche({ path: join(dataDirectory, "collection.db") });

const rpc = BrowserView.defineRPC<AncheRPC>({
	handlers: {
		requests: {
			decks: () => anche.decks(),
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
