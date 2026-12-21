import { Button } from "@anche/ui";
import * as sx from "@stylexjs/stylex";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ArchivePreview } from "../shared/rpc.ts";
import { countOf } from "./format.ts";
import { collection } from "./collection.ts";
import { styles as s } from "./workspace.tsx";
export function Archive() {
	const client = useQueryClient();
	const [preview, set] = useState<ArchivePreview>(null);
	const [busy, wait] = useState(false);
	const [message, report] = useState("");
	async function choose() {
		wait(true);
		report("");
		set(null);
		try {
			set(await collection.previewArchive({}));
		} catch {
			report("Could not open the archive.");
		} finally {
			wait(false);
		}
	}
	async function confirm(id: string) {
		wait(true);
		try {
			const ok = await collection.confirmArchive({ id });
			report(ok ? "Imported · ⌘Z to undo" : "Import failed. Choose the file again.");
		} catch {
			report("Check Decks before trying again.");
		} finally {
			set(null);
			wait(false);
			await client.invalidateQueries({ queryKey: ["collection"] });
		}
	}
	return (
		<div {...sx.props(s.panel)}>
			<div {...sx.props(s.spread)}>
				<strong>Anki package · .apkg or .colpkg</strong>
				<Button disabled={busy} onClick={() => void choose()}>
					Choose Anki package
				</Button>
			</div>
			<div {...sx.props(s.muted)}>
				Choose a package up to 128 MB. Nested decks, tags and schedules are preserved. Existing cards are skipped.
				Custom templates are converted to study text without scripts or styling. Check the sample before importing.
			</div>
			{preview &&
				("error" in preview ? (
					<div role="alert">{preview.error}</div>
				) : (
					<>
						<strong>
							{countOf(preview.cards, "card")} · {countOf(preview.reviews, "history entry", "history entries")} ·{" "}
							{preview.decks.join(", ")}
						</strong>
						<div {...sx.props(s.muted)}>
							{preview.duplicates} existing notes skipped · {preview.suspended} suspended · {preview.media} media files
						</div>
						{preview.sample
							.map((face, index) => ({ ...face, id: index }))
							.map((face) => (
								<div key={face.id} {...sx.props(s.grid)}>
									<strong>{face.question}</strong>
									<span>{face.answer}</span>
								</div>
							))}
						<div {...sx.props(s.row)}>
							<Button disabled={busy} onClick={() => set(null)}>
								Cancel
							</Button>
							<Button disabled={busy} variant="primary" onClick={() => void confirm(preview.id)}>
								{"Import " + countOf(preview.cards, "Anki card")}
							</Button>
						</div>
					</>
				))}
			<div role="status">{busy ? "Working…" : message}</div>
		</div>
	);
}
