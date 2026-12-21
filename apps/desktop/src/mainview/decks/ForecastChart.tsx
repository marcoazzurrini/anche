import { SegmentedControl, text } from "@anche/ui";
import { tokens } from "@anche/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useState } from "react";
import { formatCount } from "../format.ts";
import { useForecast } from "../queries.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Each range is drawn as about thirty to fifty bars, so longer ranges group several days into one bar. */
const RANGES = {
	"30": { label: "30 days", days: 30, daysPerBar: 1, labelEvery: 5 },
	"90": { label: "90 days", days: 90, daysPerBar: 3, labelEvery: 5 },
	"364": { label: "1 year", days: 364, daysPerBar: 7, labelEvery: 8 },
} as const;
type RangeKey = keyof typeof RANGES;
const RANGE_BY_DAYS = new Map<number, (typeof RANGES)[RangeKey]>(
	Object.values(RANGES).map((range) => [range.days, range]),
);
const RANGE_OPTIONS = [
	{ value: "30", label: RANGES["30"].label },
	{ value: "90", label: RANGES["90"].label },
	{ value: "364", label: RANGES["364"].label },
] satisfies { value: RangeKey; label: string }[];

const styles = stylex.create({
	header: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 },
	title: { margin: 0, color: tokens.text1 },
	chart: {
		display: "flex",
		alignItems: "flex-end",
		flexGrow: 1,
		minHeight: 180,
		margin: 0,
		padding: 0,
		listStyle: "none",
	},
	daily: { gap: 10 },
	grouped: { gap: 4 },
	column: {
		display: "flex",
		flexDirection: "column",
		alignItems: "center",
		justifyContent: "flex-end",
		flexGrow: 1,
		flexBasis: 0,
		minWidth: 0,
		height: "100%",
		gap: 6,
	},
	barArea: { display: "flex", alignItems: "flex-end", flexGrow: 1, width: "100%", minHeight: 0 },
	bar: { width: "100%", minHeight: 2, borderRadius: "6px 6px 2px 2px", backgroundColor: tokens.chartMuted },
	today: { backgroundColor: tokens.accent },
	height: (share: number) => ({ height: `${share * 100}%` }),
	// Every column keeps the height of a label, so the bars share one baseline. The text may overflow sideways.
	tick: { height: 16, color: tokens.text2, overflow: "visible" },
	tickToday: { fontWeight: 600, color: tokens.text1 },
	footer: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: 16, color: tokens.text2 },
	key: { display: "flex", alignItems: "center", gap: 6 },
	dot: { width: 8, height: 8, borderRadius: tokens.rFull, backgroundColor: tokens.chartMuted },
	summary: { marginLeft: "auto" },
});

type Bar = { startsAt: Date; cards: number };

function toBars(counts: number[], daysPerBar: number, today: number): Bar[] {
	const bars: Bar[] = [];
	for (let day = 0; day < counts.length; day += daysPerBar) {
		const cards = counts.slice(day, day + daysPerBar).reduce((total, count) => total + count, 0);
		bars.push({ startsAt: new Date(today + day * DAY_MS), cards });
	}
	return bars;
}

function summarise(counts: number[], bars: Bar[], daysPerBar: number): string {
	const total = counts.reduce((sum, count) => sum + count, 0);
	const perDay = total / Math.max(1, counts.length);
	// A small average keeps one decimal, so a handful of reviews does not read as none.
	const average = `Average ${perDay < 10 ? Number(perDay.toFixed(1)) : formatCount(Math.round(perDay))} a day`;
	const peak = bars.reduce<Bar | null>((best, bar) => (best === null || bar.cards > best.cards ? bar : best), null);
	if (daysPerBar !== 1 || peak === null || peak.cards === 0) return average;
	const day = `${peak.startsAt.toLocaleDateString("en-US", { weekday: "long" })} ${peak.startsAt.getDate()}`;
	return `${average} · peak ${formatCount(peak.cards)} on ${day}`;
}

/**
 * How many reviews fall due in the coming days, for one deck. New cards are
 * not part of it. The user picks how far ahead to look.
 */
export function ForecastChart({ deckId }: { deckId: string | null }) {
	const [rangeKey, setRangeKey] = useState<RangeKey>("30");
	const forecast = useForecast({ deckId, days: RANGES[rangeKey].days });
	// The chart describes the counts it has, which lag behind the chosen range while the new one loads.
	const range = RANGE_BY_DAYS.get(forecast.data?.length ?? 0) ?? RANGES[rangeKey];
	// Captured when the counts arrive, so the dates under the bars belong to those counts.
	const today = forecast.dataUpdatedAt;
	const counts = forecast.data ?? [];
	const bars = toBars(counts, range.daysPerBar, today);
	const tallest = Math.max(1, ...bars.map((bar) => bar.cards));
	const summary = summarise(counts, bars, range.daysPerBar);

	return (
		<>
			<div {...stylex.props(styles.header)}>
				<h2 {...stylex.props(text.bodyStrong, styles.title)}>Forecast</h2>
				<SegmentedControl label="Forecast range" value={rangeKey} onValueChange={setRangeKey} options={RANGE_OPTIONS} />
			</div>
			<ol
				aria-label={`Reviews due in the next ${range.label}`}
				{...stylex.props(styles.chart, range.daysPerBar === 1 ? styles.daily : styles.grouped)}
			>
				{bars.map((bar, index) => {
					const isToday = index === 0;
					const date =
						range.daysPerBar === 1
							? String(bar.startsAt.getDate())
							: bar.startsAt.toLocaleDateString("en-US", { day: "numeric", month: "short" });
					const fullDate = bar.startsAt.toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" });
					return (
						<li
							key={bar.startsAt.getTime()}
							aria-label={`${fullDate}: ${bar.cards}`}
							title={`${fullDate}: ${formatCount(bar.cards)}`}
							{...stylex.props(styles.column)}
						>
							<span {...stylex.props(styles.barArea)}>
								<span {...stylex.props(styles.bar, isToday && styles.today, styles.height(bar.cards / tallest))} />
							</span>
							<span
								aria-hidden="true"
								{...stylex.props(text.caption, text.noWrap, styles.tick, isToday && styles.tickToday)}
							>
								{index % range.labelEvery === 0 ? date : ""}
							</span>
						</li>
					);
				})}
			</ol>
			<div {...stylex.props(text.caption, styles.footer)}>
				<span {...stylex.props(styles.key)}>
					<span {...stylex.props(styles.dot, styles.today)} />
					Today
				</span>
				<span {...stylex.props(styles.key)}>
					<span {...stylex.props(styles.dot)} />
					Scheduled
				</span>
				<span {...stylex.props(styles.summary)}>{summary}</span>
			</div>
		</>
	);
}
