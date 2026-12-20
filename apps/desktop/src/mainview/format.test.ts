import { expect, test } from "bun:test";
import { countOf, formatCount, formatTimeAgo } from "./format.ts";

const NOW = new Date(2026, 11, 20, 12, 0, 0).getTime();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

test("counts get thousands separators and the right noun", () => {
	expect(formatCount(1240)).toBe("1,240");
	expect(countOf(1, "card")).toBe("1 card");
	expect(countOf(0, "card")).toBe("0 cards");
	expect(countOf(1240, "card")).toBe("1,240 cards");
	expect(countOf(2, "review is", "reviews are")).toBe("2 reviews are");
});

test("a time in the past is written in the largest unit that fits", () => {
	expect(formatTimeAgo(NOW, NOW)).toBe("1 min ago");
	expect(formatTimeAgo(NOW - 59 * MINUTE, NOW)).toBe("59 min ago");
	expect(formatTimeAgo(NOW - 2 * HOUR, NOW)).toBe("2 h ago");
	expect(formatTimeAgo(NOW - 23 * HOUR, NOW)).toBe("23 h ago");
	expect(formatTimeAgo(NOW - 24 * HOUR, NOW)).toBe("Yesterday");
	expect(formatTimeAgo(NOW - 72 * HOUR, NOW)).toBe("3 days ago");
});

test("a time in the future is treated as now", () => {
	expect(formatTimeAgo(NOW + HOUR, NOW)).toBe("1 min ago");
});
