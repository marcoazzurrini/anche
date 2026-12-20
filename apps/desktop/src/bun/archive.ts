import { type Anche, readAnki, cardFaces } from "@anche/core";
import { Utils } from "electrobun/main";
import type { ArchivePreview } from "../shared/rpc.ts";

/** One pending snapshot. The window approves the exact bytes that were previewed. */
export function archives(anche: Anche) {
	let pending: { id: string; notes: ReturnType<typeof readAnki> } | undefined;
	return {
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
				const notes = readAnki(await file.bytes());
				const id = crypto.randomUUID();
				pending = { id, notes };
				return {
					id,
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
					error:
						"Could not read every card. Use a basic or cloze package without media, filtered or suspended cards. Nothing was imported.",
				};
			}
		},
		confirmArchive({ id }: { id: string }) {
			if (!pending || pending.id !== id) return false;
			const { notes } = pending;
			pending = undefined;
			try {
				return anche.execute({ kind: "importAnki", notes }).kind === "applied";
			} catch {
				return false;
			}
		},
	};
}
