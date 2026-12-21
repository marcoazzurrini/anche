import { grade, graderModel } from "./grading.ts";
import { voice } from "./voice.ts";
import { archives } from "./archive.ts";
import { monitor } from "./monitor.ts";
import { createTutor } from "./models.ts";
import { unlinkSync, statSync, renameSync, mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DeckId, openAnche } from "@anche/core";
import { BrowserView, BrowserWindow, Updater, Utils } from "electrobun/main";
import type { Checkpoint, AncheRPC } from "../shared/rpc.ts";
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
// Only isolated desktop tests supply both a debug port and a disposable collection.
const testReview =
	process.env["ANCHE_DEBUG_PORT"] && process.env["ANCHE_DATA_DIR"] && process.env["ANCHE_TEST_REVIEW"] === "1";
const tutor = createTutor(anche, dataDirectory, !!testReview);
const resumeFile = join(dataDirectory, "update-session.json");
type SavedWindow = { snapshot: Checkpoint; frame: ReturnType<BrowserWindow["getFrame"]> };
function readWindow(): SavedWindow | null {
	if (!existsSync(resumeFile)) return null;
	try {
		if (Date.now() - statSync(resumeFile).mtimeMs > 120000) return null;
		return JSON.parse(readFileSync(resumeFile, "utf8")) as SavedWindow;
	} catch {
		return null;
	} finally {
		unlinkSync(resumeFile);
	}
}
const savedWindow = readWindow();
let initial = savedWindow?.snapshot ?? null;
const rpc = BrowserView.defineRPC<AncheRPC>({
	handlers: {
		requests: {
			...archives(anche, dataDirectory),
			resume: () => {
				const snapshot = initial;
				initial = null;
				return snapshot;
			},
			appVersion: () => Updater.localInfo.version(),
			statistics: ({ deckId, days }) => anche.statistics(deckId ? DeckId.parse(deckId) : undefined, days),
			reviews: () => anche.reviews(),
			retention: async (input) => {
				if (input.percent !== undefined) {
					await anche.setRetention(input.percent);
					percent = input.percent;
					writeFileSync(preferences, String(percent));
				}
				return percent;
			},
			chats: tutor.chats,
			transcript: ({ id }) => tutor.transcript(id),
			ask: (input) => observe("agent", () => tutor.ask(input)),
			grader: () => graderModel(),
			voice: (request) =>
				testReview
					? { text: request.action === "stop" ? "I think it is Paris" : "" }
					: observe("voice", () => voice(request)),
			grade: ({ cardId, answer, deckId }) => {
				const card = anche.nextCard(DeckId.parse(deckId));
				if (testReview && card?.id === cardId)
					return { model: "fixture", rating: "hard" as const, reason: "Correct after hesitation." };
				return card?.id === cardId
					? observe("grade", () => grade({ question: card.question, reference: card.answer, answer }))
					: { rating: null, model: "", reason: "Card changed. Grade yourself." };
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
const mainWindow = new BrowserWindow({
	title: "Anche",
	hidden,
	activate: !hidden,
	url: "views://mainview/index.html",
	titleBarStyle: "hiddenInset",
	frame: savedWindow?.frame ?? { width: 1280, height: 800, x: 120, y: 80 },
	rpc,
});

// Only a local updater with a validated bundle waiting requests a restart.
const request = join(dataDirectory, "restart-request");
let preparing = false;
setInterval(async () => {
	if (preparing || !existsSync(request)) return;
	preparing = true;
	try {
		const id = readFileSync(request, "utf8");
		if (Date.now() - statSync(request).mtimeMs > 15000) return;
		const snapshot = await rpc.request.checkpoint({});
		if (!snapshot || !existsSync(request) || readFileSync(request, "utf8") !== id) return;
		writeFileSync(resumeFile + ".tmp", JSON.stringify({ snapshot, frame: mainWindow.getFrame() }), { mode: 0o600 });
		renameSync(resumeFile + ".tmp", resumeFile);
		unlinkSync(request);
		Utils.quit();
	} catch (error) {
		process.stderr.write("Update postponed: " + String(error) + "\n");
	} finally {
		preparing = false;
	}
}, 500);
