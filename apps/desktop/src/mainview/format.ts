/** How the interface writes numbers and times. */

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** A whole number with thousands separators, such as "1,240". */
export function formatCount(value: number): string {
	return value.toLocaleString("en-US");
}

/** A count with its noun, such as "1 card" or "1,240 cards". */
export function countOf(value: number, singular: string, plural = `${singular}s`): string {
	return `${formatCount(value)} ${value === 1 ? singular : plural}`;
}

/** How long ago `then` was, such as "2 h ago", "Yesterday" or "3 days ago". */
export function formatTimeAgo(then: number, now: number): string {
	const elapsed = Math.max(0, now - then);
	if (elapsed < HOUR_MS) return `${Math.max(1, Math.floor(elapsed / MINUTE_MS))} min ago`;
	if (elapsed < DAY_MS) return `${Math.floor(elapsed / HOUR_MS)} h ago`;
	const days = Math.floor(elapsed / DAY_MS);
	return days === 1 ? "Yesterday" : `${days} days ago`;
}
