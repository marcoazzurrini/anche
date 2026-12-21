import { join } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { type Anche, readAnki, cardFaces } from "@anche/core";
import { Utils } from "electrobun/main";
import type { ArchivePreview } from "../shared/rpc.ts";

/** One pending snapshot. The window approves the exact bytes that were previewed. */
export function archives(anche: Anche, directory: string) {
	const folder = join(directory, "media");
	let pending: { assets: Map<string, Uint8Array>; id: string; notes: ReturnType<typeof readAnki> } | undefined;
	return {
		async media({ key }: { key: string }) {
			if (!/^[a-f0-9]{64}\.(png|jpe?g|gif|webp|mp3|ogg|wav|m4a|mp4|webm)$/.test(key)) return null;
			const file = Bun.file(join(folder, key));
			if (!(await file.exists())) return null;
			return "data:" + file.type + ";base64," + Buffer.from(await file.arrayBuffer()).toString("base64");
		},
		async previewArchive(): Promise<ArchivePreview> {
			pending = undefined;
			// End-to-end tests supply the picker result in a disposable collection.
			const fixture =
				process.env["ANCHE_DEBUG_PORT"] && process.env["ANCHE_DATA_DIR"]
					? process.env["ANCHE_TEST_ARCHIVE"]
					: undefined;
			const path =
				fixture ?? (await Utils.openFileDialog({ canChooseDirectory: false, allowsMultipleSelection: false }))[0];
			if (!path) return null;
			try {
				const file = Bun.file(path);
				if (file.size > 128 * 1024 * 1024) return { error: "Choose an archive below 128 MB." };
				const assets = new Map<string, Uint8Array>();
				const all = readAnki(await file.bytes(), assets);
				const notes = anche.fresh(all);
				if (!notes.length) return { error: "All cards are already in your collection. Your schedules are unchanged." };
				const id = crypto.randomUUID();
				pending = { id, notes, assets };
				return {
					id,
					duplicates: all.length - notes.length,
					media: assets.size,
					suspended: notes.flatMap((n) => n.sources).filter((x) => x.card.queue === -1).length,
					decks: [...new Set(notes.map((n) => n.deck))],
					cards: notes.reduce((sum, n) => sum + n.sources.length, 0),
					reviews: notes.reduce((count, n) => count + n.sources.reduce((sum, s) => sum + s.logs.length, 0), 0),
					sample: notes
						.slice(0, 4)
						.flatMap((n) => cardFaces(n.content))
						.slice(0, 4),
				};
			} catch {
				return {
					error: "Could not read every card. Check the package, note templates and size. Nothing was imported.",
				};
			}
		},
		confirmArchive({ id }: { id: string }) {
			if (!pending || pending.id !== id) return false;
			const { notes, assets } = pending;
			pending = undefined;
			try {
				if (assets.size) mkdirSync(folder, { recursive: true });
				for (const [key, data] of assets) writeFileSync(join(folder, key), data, { mode: 0o600 });
				return anche.execute({ kind: "importAnki", notes }).kind === "applied";
			} catch {
				return false;
			}
		},
	};
}
