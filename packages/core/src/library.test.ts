import { expect, test } from "bun:test";
import { IN_MEMORY, openAnche, readAnki } from "./index.ts";
import { archive } from "./anki.fixture.ts";

test("grouping studied decks preserves card identity, separate queues, history and undo", () => {
	let at = new Date(2026, 1, 1, 13);
	const app = openAnche({ path: IN_MEMORY, now: () => at });
	try {
		for (const name of ["TypeScript", "Node.js"]) {
			const r = app.execute({ kind: "createDeck", name });
			if (r.kind !== "applied" || !r.created) throw Error();
			app.execute({ kind: "addNote", deckId: r.created.id, content: { kind: "basic", front: name, back: "Answer" } });
		}
		const ids = app.decks().map((d) => d.id);
		app.execute({ kind: "groupDecks", name: "Interview Prep", ids });
		const parent = app.decks()[0];
		if (!parent) throw Error();
		expect(parent.cardCount).toBe(2);
		expect(parent.due.new).toBe(2);
		const first = app.nextCard(parent.id);
		if (!first) throw Error();
		expect(app.nextCard(first.deckId)?.id).toBe(first.id);
		app.execute({ kind: "reviewCard", cardId: first.id, rating: "easy", duration: 4500 });
		expect(app.nextCard(parent.id)?.id).not.toBe(first.id);
		expect(app.statistics(parent.id, 30).ms).toBe(4500);
		expect(app.forecast({ deckId: parent.id, days: 365 }).reduce((a, b) => a + b, 0)).toBe(1);
		at = new Date(2026, 2, 1, 13);
		app.execute({ kind: "reviewCard", cardId: first.id, rating: "again", duration: 8000 });
		expect(app.statistics(parent.id, 30).retention).toEqual({ correct: 0, count: 1 });
		app.undo();
		app.undo();
		app.undo();
		expect(app.decks().map((d) => d.id)).toEqual(ids);
		expect(app.statistics(undefined, 365).ms).toBe(0);
	} finally {
		app.close();
	}
});
test("nested packages preserve suspended cards and skip duplicates without creating an undo entry", () => {
	const app = openAnche({ path: IN_MEMORY });
	try {
		const notes = readAnki(archive(true, -1)).map((n) => ({ ...n, deck: "Languages::Italian::Cities" }));
		app.execute({ kind: "importAnki", notes });
		expect(app.decks().map((d) => d.name)).toEqual(["Languages", "Italian", "Cities"]);
		expect(app.fresh(notes)).toHaveLength(0);
		expect(app.nextCard()).toBeNull();
		const parent = app.decks()[0];
		if (!parent) throw Error();
		const card = app.notes(parent.id)[0]?.cards[0];
		if (!card) throw Error();
		expect(card.suspended).toBe(true);
		app.execute({ kind: "suspend", cardId: card.id, suspended: false });
		expect(app.nextCard(parent.id)?.id).toEqual(card.id);
		app.undo();
		app.execute({ kind: "importAnki", notes });
		app.undo();
		expect(app.decks()).toEqual([]);
	} finally {
		app.close();
	}
});

import { mediaResolver } from "./media.ts";
import { zipSync, strToU8 } from "fflate";
import { zstdCompressSync } from "node:zlib";
test("legacy and compressed media map names to local content and preserve missing references", () => {
	const data = strToU8("audio");
	for (const modern of [false, true]) {
		const assets = new Map<string, Uint8Array>();
		const list = modern
			? zstdCompressSync(Uint8Array.from([10, 7, 10, 5, ...strToU8("a.mp3")]))
			: strToU8('{"0":"a.mp3"}');
		const resolve = mediaResolver(zipSync({ media: list, "0": modern ? zstdCompressSync(data) : data }), assets);
		expect(resolve("[sound:a.mp3]")).toMatch(/^\[media:[a-f0-9]{64}\.mp3\]$/);
		expect([...assets.values()].map((v) => new TextDecoder().decode(v))).toEqual(["audio"]);
		expect(resolve('<img src="absent.png">')).toBe("[Missing media: absent.png]");
	}
});
