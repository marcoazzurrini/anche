import { Database } from "bun:sqlite";
import { zstdDecompressSync } from "node:zlib";
import { unzipSync } from "fflate";
import { z } from "zod";
import { NoteContent, cardFaces } from "./note-content.ts";
import { newSchedule, reschedule, Rating, type Schedule } from "./scheduling.ts";

const limit = 128 * 1024 * 1024;
const integer = z.number().int();
const Log = z.looseObject({ id: integer, cid: integer, ease: integer.min(0).max(4) });
const SourceCard = z.looseObject({
	id: integer,
	nid: integer,
	did: integer,
	ord: integer,
	queue: integer.min(0).max(3),
	due: integer,
	ivl: integer,
	reps: integer,
	lapses: integer,
	odid: integer,
	fields: z.string(),
});
export const Source = z.object({ card: SourceCard, logs: z.array(Log), created: integer });
export const AnkiNotes = z
	.array(z.object({ deck: z.string().trim().min(1), content: NoteContent, sources: z.array(Source).min(1) }))
	.min(1);
export type AnkiNotes = z.infer<typeof AnkiNotes>;
type Source = z.infer<typeof Source>;

export function ratings(source: Source) {
	return source.logs.flatMap((log) => {
		const rating = Rating.options[log.ease - 1];
		return rating ? [{ at: log.id, rating }] : [];
	});
}

/** Keep the original deadline and interval. Estimate memory from the chronological rating sequence. */
export function importedSchedule(source: Source, now: Date): Schedule {
	const { card, created } = source;
	if (card.queue === 0) return newSchedule(now);
	const dueAt = new Date((card.queue === 1 ? card.due : created) * 1000);
	if (card.queue !== 1) dueAt.setDate(dueAt.getDate() + card.due);
	if (!Number.isFinite(dueAt.getTime())) throw new Error("Invalid due date");
	const history = ratings(source);
	const last = history.at(-1)?.at ?? Math.min(now.getTime(), dueAt.getTime() - Math.max(1, card.ivl) * 86400000);
	const steps = history.length ? history : [{ at: last, rating: Rating.enum.good }];
	let state = newSchedule(new Date(steps[0]?.at ?? last));
	for (const step of steps) state = reschedule({ schedule: state, rating: step.rating, now: new Date(step.at) });
	const status = card.queue === 2 ? "review" : "learning";
	return {
		status,
		dueAt,
		memory: {
			...z.record(z.string(), z.unknown()).parse(state.memory),
			dueAt,
			lastReviewAt: new Date(last),
			state: status === "review" ? 2 : 1,
			scheduleStatus: status,
			reps: card.reps,
			lapses: card.lapses,
			scheduledDays: card.ivl,
		},
	};
}

function plain(text: string) {
	if (/\[sound:|<(img|audio|video)\b/i.test(text)) throw new Error("Media is unsupported");
	return text
		.replace(/<br\s*\/?>|<\/div>/gi, "\n")
		.replace(/<[^>]+>/g, "")
		.replaceAll("&nbsp;", " ")
		.replaceAll("&lt;", "<")
		.replaceAll("&gt;", ">")
		.replaceAll("&amp;", "&")
		.trim();
}

/** Read the collection in isolation. Never extract paths or run SQL from the archive. */
export function readAnki(bytes: Uint8Array): AnkiNotes {
	if (bytes.length > limit) throw new Error("Archive too large");
	let remaining = limit;
	const files = unzipSync(bytes, {
		filter: (file) => {
			if (!/^collection\.anki(?:2|21|21b)$/.test(file.name)) return false;
			remaining -= file.originalSize;
			if (remaining < 0) throw new Error("Collection too large");
			return true;
		},
	});
	const modern = files["collection.anki21b"];
	const data = modern
		? zstdDecompressSync(modern, { maxOutputLength: limit })
		: (files["collection.anki21"] ?? files["collection.anki2"]);
	if (!data || data.length > limit || Buffer.from(data.subarray(0, 16)).toString() !== "SQLite format 3\0")
		throw new Error("No database");
	const db = Database.deserialize(data, true);
	try {
		db.run("PRAGMA trusted_schema = OFF");
		const col = z.object({ crt: integer, decks: z.string() }).parse(db.query("SELECT crt,decks FROM col").get());
		const names = new Map<number, string>();
		if (db.query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='decks'").get()) {
			for (const d of z
				.array(z.object({ id: integer, name: z.string() }))
				.parse(db.query("SELECT id,name FROM decks").all()))
				names.set(d.id, d.name.replaceAll("\x1f", " · "));
		} else {
			for (const [id, d] of Object.entries(
				z.record(z.string(), z.object({ name: z.string() })).parse(JSON.parse(col.decks)),
			))
				names.set(Number(id), d.name);
		}
		const logs = Map.groupBy(z.array(Log).parse(db.query("SELECT * FROM revlog ORDER BY id").all()), (l) => l.cid);
		const rows = z
			.array(SourceCard)
			.min(1)
			.max(50000)
			.parse(
				db
					.query(
						"SELECT c.*,n.flds AS fields FROM cards c LEFT JOIN notes n ON n.id=c.nid ORDER BY c.nid,c.ord LIMIT 50001",
					)
					.all(),
			);
		const notes: AnkiNotes = [];
		for (const cards of Map.groupBy(rows, (c) => c.nid).values()) {
			const first = cards[0];
			if (!first) continue;
			const deck = names.get(first.did);
			if (!deck || cards.some((c) => c.odid !== 0 || c.did !== first.did)) throw new Error("Filtered or split deck");
			const [front = "", back = "", ...other] = first.fields.split("\x1f").map(plain);
			const content = NoteContent.parse(
				/\{\{c\d+::/.test(front) ? { kind: "cloze", text: front } : { kind: "basic", front, back },
			);
			const faces = cardFaces(content);
			if (
				other.some(Boolean) ||
				faces.length !== cards.length ||
				cards.some((c, i) => c.ord + (content.kind === "cloze" ? 1 : 0) !== faces[i]?.ordinal)
			)
				throw new Error("Unsupported template");
			const sources = cards.map((card) => ({ card, logs: logs.get(card.id) ?? [], created: col.crt }));
			for (const card of cards) logs.delete(card.id);
			notes.push({ deck, content, sources });
		}
		if (logs.size) throw new Error("Unmatched review history");
		return AnkiNotes.parse(notes);
	} finally {
		db.close();
	}
}
