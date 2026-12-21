import { NoteContent, cardFaces } from "./note-content.ts";
import { type Database, schema } from "@anche/db";
import { eq, inArray } from "drizzle-orm";
import { Source } from "./anki.ts";
import { Rating, endOfStudyDay, memorySnapshot } from "./scheduling.ts";
const day = 86400000;
function studyDay(at: number) {
	const d = endOfStudyDay(new Date(at));
	return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / day - 1;
}
type Entry = { id: string; at: number; rating: Rating; duration: number | null; age: "Learning" | "Young" | "Mature" };
const age = (review: boolean, days: number): Entry["age"] => (!review ? "Learning" : days >= 21 ? "Mature" : "Young");
export function statistics(db: Database, ids: string[] | undefined, days: number, now: Date) {
	const cards = db
		.select({ card: schema.cards, content: schema.notes.content, source: schema.ankiHistory.source })
		.from(schema.cards)
		.innerJoin(schema.notes, eq(schema.notes.id, schema.cards.noteId))
		.leftJoin(schema.ankiHistory, eq(schema.cards.id, schema.ankiHistory.id))
		.where(ids ? inArray(schema.notes.deckId, ids) : undefined)
		.all();
	const valid = new Set(cards.map((row) => row.card.id));
	const entries: Entry[] = [];
	const memory: NonNullable<ReturnType<typeof memorySnapshot>>[] = [];
	for (const { card, source } of cards) {
		const state = memorySnapshot(card, now);
		if (state && !card.suspended) memory.push(state);
		if (!source) continue;
		for (const log of Source.parse(source).logs) {
			const rating = Rating.options[log.ease - 1];
			if (rating)
				entries.push({
					id: card.id,
					at: log.id,
					rating,
					duration: log.time ?? null,
					age: age(log.type === 1, typeof log["lastIvl"] === "number" ? log["lastIvl"] : 0),
				});
		}
	}
	const reviews = db.$client
		.query(
			`SELECT r.row_id id,c.created_at at,c.summary,c.duration,json_extract(r."before",'$.status') status,json_extract(json_extract(r."before",'$.memory'),'$.scheduledDays') interval FROM change_sets c JOIN row_changes r ON c.id=r.change_set_id WHERE c.undone_at IS NULL AND r.table_name='cards' AND c.summary LIKE 'Review card as %'`,
		)
		.all() as { id: string; at: number; summary: string; duration: number | null; status: string; interval: number }[];
	for (const row of reviews)
		if (valid.has(row.id))
			entries.push({
				...row,
				rating: Rating.parse(row.summary.split(" ").at(-1)),
				age: age(row.status === "review", row.interval),
			});
	const today = studyDay(now.getTime());
	const daily = new Map<number, number>();
	const hourly = Array.from({ length: 24 }, () => ({ count: 0, correct: 0 }));
	const ages = {
		Learning: { count: 0, correct: 0 },
		Young: { count: 0, correct: 0 },
		Mature: { count: 0, correct: 0 },
	};
	const ratings = { again: 0, hard: 0, good: 0, easy: 0 };
	let ms = 0,
		timed = 0;
	const first = new Set<string>();
	const misses = new Map<string, number>();
	const retention = { correct: 0, count: 0 };
	for (const row of entries.toSorted((a, b) => a.at - b.at)) {
		const d = studyDay(row.at);
		if (row.at > now.getTime()) continue;
		daily.set(d, (daily.get(d) ?? 0) + 1);
		if (d <= today - days) continue;
		ratings[row.rating]++;
		if (row.duration != null && row.duration > 0) {
			ms += row.duration;
			timed++;
		}
		const correct = Number(row.rating !== "again");
		if (!correct) misses.set(row.id, (misses.get(row.id) ?? 0) + 1);
		const hour = hourly[new Date(row.at).getHours()];
		if (hour) {
			hour.count++;
			hour.correct += correct;
		}
		const key = row.id + ":" + d;
		if (first.has(key)) continue;
		first.add(key);
		const bucket = ages[row.age];
		bucket.count++;
		bucket.correct += correct;
		if (row.age !== "Learning") {
			retention.count++;
			retention.correct += correct;
		}
	}
	let best = 0,
		run = 0,
		last = -Infinity;
	for (const d of daily.keys()) {
		run = d === last + 1 ? run + 1 : 1;
		best = Math.max(best, run);
		last = d;
	}
	const calendar = Array.from({ length: 365 }, (_, i) => daily.get(today - 364 + i) ?? 0);
	const mean = (key: keyof NonNullable<ReturnType<typeof memorySnapshot>>) =>
		memory.length ? memory.reduce((s, m) => s + m[key], 0) / memory.length : null;
	const weakest = [...misses]
		.toSorted((a, b) => b[1] - a[1])
		.slice(0, 5)
		.map(([id, count]) => {
			const row = cards.find((c) => c.card.id === id);
			const question = row
				? cardFaces(NoteContent.parse(row.content)).find((f) => f.ordinal === row.card.ordinal)?.question
				: undefined;
			return { id, count, question: question?.replace(/\[media:[^\]]+\]/g, "[media]").slice(0, 120) ?? "Card" };
		});
	return {
		ratings,
		ages,
		retention,
		hourly,
		calendar,
		today,
		best,
		streak: last >= today - 1 ? run : 0,
		ms,
		timed,
		tracked: memory.length,
		stability: mean("stability"),
		difficulty: mean("difficulty"),
		recall: mean("recall"),
		weakest,
	};
}
