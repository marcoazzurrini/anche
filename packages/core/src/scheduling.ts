/**
 * Decides when a card is shown next.
 *
 * This module hides the FSRS library. The rest of core sees a `Schedule`: when
 * the card is due, a status for counting, and an opaque memory state that only
 * this module reads.
 */
import { DefaultScheduler, Rating as FsrsRating } from "ts-fsrs";
import { z } from "zod";

export const Rating = z.enum(["again", "hard", "good", "easy"]);
export type Rating = z.infer<typeof Rating>;

export const ScheduleStatus = z.enum(["new", "learning", "review"]);
export type ScheduleStatus = z.infer<typeof ScheduleStatus>;

export type Schedule = {
	dueAt: Date;
	/** new: never reviewed. learning: in short steps after a first review or a lapse. review: spaced by days. */
	status: ScheduleStatus;
	/** The FSRS memory state as JSON. Only this module interprets it. */
	memory: unknown;
};

/** The hour at which a study day ends and the next one starts, in local time. Matches Anki. */
const DAY_ROLLOVER_HOUR = 4;

const FSRS_GRADE = {
	again: FsrsRating.Again,
	hard: FsrsRating.Hard,
	good: FsrsRating.Good,
	easy: FsrsRating.Easy,
} as const satisfies Record<Rating, FsrsRating>;

// Fuzz adds randomness to intervals. It is off so that a review always gives the same result.
const scheduler = await DefaultScheduler({ enableFuzz: false });

export function makeScheduler(percent: number) {
	return DefaultScheduler({
		enableFuzz: false,
		desiredRetention: z.number().int().min(80).max(97).parse(percent) / 100,
	});
}
type FsrsCard = ReturnType<typeof scheduler.newCard>;

/** The saved memory state. JSON turns dates into text, so they are parsed back here. */
const SavedMemory = z.looseObject({
	dueAt: z.coerce.date(),
	lastReviewAt: z.coerce.date().nullable(),
	scheduleStatus: ScheduleStatus,
	scheduledDays: z.number(),
	lapses: z.number(),
});

function toSchedule(card: FsrsCard): Schedule {
	return { dueAt: card.dueAt, status: ScheduleStatus.parse(card.scheduleStatus), memory: card };
}

function toFsrsCard(schedule: Schedule): FsrsCard {
	// The library validates the card itself when it is used, so the cast only names the type.
	return SavedMemory.parse(schedule.memory) as unknown as FsrsCard;
}

/** The schedule of a card that has never been reviewed. It is available at once. */
export function newSchedule(now: Date): Schedule {
	return toSchedule(scheduler.newCard({ now }));
}

/** The schedule after the user reviews the card at `now` with `rating`. */
export function reschedule(
	{ schedule, rating, now }: { schedule: Schedule; rating: Rating; now: Date },
	engine = scheduler,
): Schedule {
	return toSchedule(engine.review({ card: toFsrsCard(schedule), grade: FSRS_GRADE[rating], now }).card);
}

/** When the card would be due next for each possible rating, without changing anything. */
export function previewDueDates(
	{ schedule, now }: { schedule: Schedule; now: Date },
	engine = scheduler,
): Record<Rating, Date> {
	const card = toFsrsCard(schedule);
	const dueAfter = (rating: Rating) => engine.review({ card, grade: FSRS_GRADE[rating], now }).card.dueAt;
	return { again: dueAfter("again"), hard: dueAfter("hard"), good: dueAfter("good"), easy: dueAfter("easy") };
}

/**
 * The end of the study day that contains `now`. Cards with status "review"
 * are due for the whole study day, so the day's reviews do not trickle in.
 */
export function endOfStudyDay(now: Date): Date {
	const end = new Date(now);
	end.setHours(DAY_ROLLOVER_HOUR, 0, 0, 0);
	if (end <= now) {
		end.setDate(end.getDate() + 1);
	}
	return end;
}

/** What the scheduler remembers about a card that statistics need. */
export type ReviewHistory = {
	/** The gap in days that the last review set before the next showing. 0 for a card never reviewed. */
	intervalDays: number;
	/** How many times the user forgot the card after having learned it. */
	lapses: number;
};

export function studyHistory(schedule: Schedule) {
	const card = toFsrsCard(schedule);
	return { status: schedule.status, seen: card.reps, lastSeen: card.lastReviewAt?.getTime() ?? null };
}

export function reviewHistory(schedule: Schedule): ReviewHistory {
	const { scheduledDays, lapses } = SavedMemory.parse(schedule.memory);
	return { intervalDays: scheduledDays, lapses };
}

/**
 * The ends of `days` consecutive study days, starting with the one that
 * contains `now`. A card due before the first end is due today.
 */
export function studyDayEnds({ now, days }: { now: Date; days: number }): Date[] {
	const first = endOfStudyDay(now);
	return Array.from({ length: days }, (_unused, offset) => {
		const end = new Date(first);
		end.setDate(end.getDate() + offset);
		return end;
	});
}

export function memorySnapshot(schedule: Schedule, now: Date) {
	const card = toFsrsCard(schedule);
	if (!card.lastReviewAt || !card.stability) return null;
	return {
		difficulty: card.difficulty,
		stability: card.stability,
		recall: scheduler.model.forgettingCurve(
			card,
			Math.max(0, (now.getTime() - card.lastReviewAt.getTime()) / 86400000),
		),
	};
}
