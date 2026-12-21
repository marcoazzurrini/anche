import { mediaResolver, type Assets } from "./media.ts";
import { templates, render } from "./templates.ts";
import { Database } from "bun:sqlite";
import { zstdDecompressSync } from "node:zlib";
import { unzipSync } from "fflate";
import { z } from "zod";
import { NoteContent, cardFaces } from "./note-content.ts";
import { newSchedule, reschedule, Rating, type Schedule } from "./scheduling.ts";

const limit = 128 * 1024 * 1024;
const integer = z.number().int();
const Log = z.looseObject({
	id: integer,
	cid: integer,
	type: integer.optional(),
	time: integer.optional(),
	ease: integer.min(0).max(4),
});
const SourceCard = z.looseObject({
	id: integer,
	nid: integer,
	did: integer,
	ord: integer,
	guid: z.string().optional(),
	tags: z.string().optional(),
	mid: integer.optional(),
	type: integer.optional(),
	odue: integer.optional(),
	queue: integer.min(-3).max(4),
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
	const original = card.queue < 0 || card.queue === 4 || card.odid ? (card.type ?? 2) : card.queue;
	const due = card.odid ? (card.odue ?? card.due) : card.due;
	// Hidden and filtered cards carry a type rather than a scheduling queue.
	const queue = original === 1 || original === 3 ? (due > 100000000 ? 1 : 3) : original;
	if (queue === 0) return newSchedule(now);
	const dueAt = new Date((queue === 1 ? due : created) * 1000);
	if (queue !== 1) dueAt.setDate(dueAt.getDate() + due);
	if (!Number.isFinite(dueAt.getTime())) throw new Error("Invalid due date");
	const history = ratings(source);
	const last = history.at(-1)?.at ?? Math.min(now.getTime(), dueAt.getTime() - Math.max(1, card.ivl) * 86400000);
	const steps = history.length ? history : [{ at: last, rating: Rating.enum.good }];
	let state = newSchedule(new Date(steps[0]?.at ?? last));
	for (const step of steps) state = reschedule({ schedule: state, rating: step.rating, now: new Date(step.at) });
	const status = queue === 2 ? "review" : "learning";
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
	return text
		.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, "\n```\n$1\n```\n")
		.replace(/<(?:b|strong)>([^<]+)<\/(?:b|strong)>/gi, "**$1**")
		.replace(/<(?:i|em)>([^<]+)<\/(?:i|em)>/gi, "*$1*")
		.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
		.replace(/<\/(p|li|pre|h[1-6]|tr)>/gi, "\n")
		.replace(/<li>/gi, "• ")
		.replaceAll("&quot;", '"')
		.replaceAll("&#39;", "'")
		.replace(/<br\s*\/?>|<\/div>/gi, "\n")
		.replace(/<[^>]+>/g, "")
		.replaceAll("&nbsp;", " ")
		.replaceAll("&lt;", "<")
		.replaceAll("&gt;", ">")
		.replaceAll("&amp;", "&")
		.trim();
}

/** Read the collection in isolation. Never extract paths or run SQL from the archive. */
export function readAnki(bytes: Uint8Array, assets: Assets = new Map()): AnkiNotes {
	const media = mediaResolver(bytes, assets);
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
	// Standalone Anki snapshots can retain the WAL header. In-memory SQLite has no sidecar files.
	if (data[18] === 2 && data[19] === 2) {
		data[18] = 1;
		data[19] = 1;
	}
	// Anki uses a custom case-insensitive collation absent from stock SQLite.
	// Substitute an equal-length built-in name in the isolated schema copy only.
	const buffer = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
	if (buffer.includes("COLLATE unicase")) {
		const snapshot = Database.deserialize(data, true);
		try {
			snapshot.run("PRAGMA trusted_schema = OFF");
			const tables = snapshot.query("SELECT sql FROM sqlite_master WHERE instr(sql,'COLLATE unicase')>0").all() as {
				sql: string;
			}[];
			for (const { sql } of tables) {
				const normalized = sql.replaceAll("COLLATE unicase", "COLLATE nocase ");
				for (let offset = buffer.indexOf(sql); offset >= 0; offset = buffer.indexOf(sql, offset + 1)) {
					buffer.write(normalized, offset);
				}
			}
		} finally {
			snapshot.close();
		}
	}
	const db = Database.deserialize(data, true);
	try {
		db.run("PRAGMA trusted_schema = OFF");
		const col = z.object({ crt: integer, decks: z.string() }).parse(db.query("SELECT crt,decks FROM col").get());
		const names = new Map<number, string>();
		if (db.query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='decks'").get()) {
			for (const d of z
				.array(z.object({ id: integer, name: z.string() }))
				.parse(db.query("SELECT id,name FROM decks").all()))
				names.set(d.id, d.name.replaceAll("\x1f", "::"));
		} else {
			for (const [id, d] of Object.entries(
				z.record(z.string(), z.object({ name: z.string() })).parse(JSON.parse(col.decks)),
			))
				names.set(Number(id), d.name);
		}
		const logs = Map.groupBy(z.array(Log).parse(db.query("SELECT * FROM revlog ORDER BY id").all()), (l) => l.cid);
		const models = templates(db);
		const columns = new Set((db.query("PRAGMA table_info(notes)").all() as { name: string }[]).map((r) => r.name));
		const metadata = ["mid", "tags", "guid"]
			.filter((k) => columns.has(k))
			.map((k) => ",n." + k)
			.join("");
		const rows = z
			.array(SourceCard)
			.min(1)
			.max(50000)
			.parse(
				db
					.query(
						`SELECT c.*,n.flds AS fields${metadata} FROM cards c LEFT JOIN notes n ON n.id=c.nid ORDER BY c.nid,c.ord LIMIT 50001`,
					)
					.all(),
			);
		const notes: AnkiNotes = [];
		for (const cards of Map.groupBy(rows, (c) => c.nid).values()) {
			const first = cards[0];
			if (!first) continue;
			const raw = first.fields.split("\x1f").map(media);
			const sources = cards.map((card) => ({ card, logs: logs.get(card.id) ?? [], created: col.crt }));

			const deck = names.get(first.odid || first.did);
			const deletion = raw.find((v) => /\{\{c\d+::/.test(v));
			if (deletion && deck && cards.every((c) => (c.odid || c.did) === (first.odid || first.did))) {
				const content = NoteContent.parse({
					kind: "cloze",
					text: plain(deletion),
					extra:
						raw
							.filter((x) => x !== deletion)
							.map(plain)
							.filter(Boolean)
							.join("\n") || undefined,
				});
				const faces = cardFaces(content);
				if (faces.length !== cards.length || cards.some((c, i) => c.ord + 1 !== faces[i]?.ordinal))
					throw new Error("Incomplete cloze");
				notes.push({ deck, content, sources });
				continue;
			}
			for (const source of sources) {
				const c = source.card;
				const destination = names.get(c.odid || c.did);
				if (!destination) throw new Error("Unknown deck");
				const template = models.get(c.mid + ":" + c.ord);
				const sides = template
					? render(template, raw, destination, c.tags ?? "")
					: c.ord === 1
						? [raw[1], raw[0]]
						: [raw[0], raw.slice(1).join("<br>")];
				const content = NoteContent.parse({ kind: "basic", front: plain(sides[0] ?? ""), back: plain(sides[1] ?? "") });
				notes.push({ deck: destination, content, sources: [source] });
			}
		}
		// Deleted Anki cards can leave orphan review logs. Only import history for live cards.
		return AnkiNotes.parse(notes);
	} finally {
		db.close();
	}
}
