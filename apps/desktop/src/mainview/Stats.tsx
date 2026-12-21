import { Button } from "@anche/ui";
import { tokens as t } from "@anche/ui/tokens.stylex";
import * as sx from "@stylexjs/stylex";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { collection } from "./collection.ts";
import { useDecks } from "./queries.ts";
import { ForecastChart } from "./decks/ForecastChart.tsx";
import { Page, styles as s } from "./workspace.tsx";

const styles = sx.create({
	charts: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(410px,100%),1fr))", gap: 18 },
	value: { fontFamily: t.fontDisplay, fontSize: 32, letterSpacing: "-0.03em" },
	bars: { display: "flex", alignItems: "end", height: 132, gap: 2 },
	cell: { backgroundColor: t.accent, borderRadius: 3, minWidth: 0, flex: 1 },
	heat: { display: "grid", gridAutoFlow: "column", gridTemplateRows: "repeat(7,1fr)", gap: 2 },
	track: { backgroundColor: t.line, borderRadius: 8, height: 7, overflow: "hidden" },
	label: { color: t.text2, fontSize: 13 },
	tile: {
		display: "flex",
		flexDirection: "column",
		gap: 8,
		padding: 20,
		borderRadius: t.rLg,
		backgroundColor: t.bgSurface,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: t.line,
	},
});
const pct = (n: number, d: number) => (d ? ((100 * n) / d).toFixed(1) + "%" : "—");
function Meter({ label, correct, count }: { label: string; correct: number; count: number }) {
	return (
		<div>
			<div {...sx.props(s.spread)}>
				<span>{label}</span>
				<span {...sx.props(styles.label)}>
					{correct} / {count} · {pct(correct, count)}
				</span>
			</div>
			<div {...sx.props(styles.track)}>
				<div
					{...sx.props(styles.cell)}
					style={{ width: count ? (100 * correct) / count + "%" : "0%", height: "100%" }}
				/>
			</div>
		</div>
	);
}
export function Stats() {
	const decks = useDecks().data ?? [];
	const [id, select] = useState("");
	const deckId = decks.find((d) => d.id === id)?.id ?? null;
	const [days, range] = useState(30);
	const query = useQuery({
		queryKey: ["collection", "statistics", deckId, days],
		queryFn: () => collection.statistics({ deckId, days }),
	});
	const target = useQuery({ queryKey: ["collection", "retentionStats"], queryFn: () => collection.retention({}) });
	const data = query.data;
	if (!data) return <Page title="Stats">{query.isError ? "Could not load statistics." : "Loading…"}</Page>;
	const daily = data.calendar.slice(-days),
		max = Math.max(...daily, 1);
	const total = Object.values(data.ratings).reduce((a, b) => a + b, 0);
	const date = (i: number) =>
		new Date((data.today - i) * 86400000).toLocaleDateString(undefined, {
			timeZone: "UTC",
			day: "numeric",
			month: "short",
		});
	const metrics = {
		Reviews: total,
		"Recall · all ratings": total ? Math.round((100 * (total - data.ratings.again)) / total) + "%" : "—",
		"True retention": pct(data.retention.correct, data.retention.count),
		"Days studied": daily.filter(Boolean).length,
		"Study time": data.timed
			? data.ms < 60000
				? (data.ms / 1000).toFixed(1) + " s"
				: Math.round(data.ms / 60000) + " min"
			: "—",
		"Average review": data.timed ? (data.ms / data.timed / 1000).toFixed(1) + " s" : "—",
	};
	return (
		<Page
			title="Stats"
			actions={
				<div {...sx.props(s.row)}>
					<select aria-label="Statistics deck" value={deckId ?? ""} onChange={(e) => select(e.target.value)}>
						<option value="">All decks</option>
						{decks.map((d) => (
							<option key={d.id} value={d.id}>
								{"· ".repeat(d.depth ?? 0)}
								{d.name}
							</option>
						))}
					</select>
					{[7, 30, 365].map((d) => (
						<Button key={d} variant={d === days ? "primary" : "secondary"} onClick={() => range(d)}>
							{d + " days"}
						</Button>
					))}
				</div>
			}
		>
			<div {...sx.props(s.grid)}>
				{Object.entries(metrics).map(([label, v]) => (
					<div key={label} {...sx.props(styles.tile)}>
						<span {...sx.props(styles.label)}>{label}</span>
						<strong {...sx.props(styles.value)}>{v}</strong>
					</div>
				))}
			</div>
			<div {...sx.props(styles.charts)}>
				<section {...sx.props(s.panel)}>
					<strong>Reviews</strong>
					<div {...sx.props(styles.bars)} style={{ gap: days === 365 ? 0 : 2 }}>
						{daily.map((n, i) => (
							<div
								key={date(days - i - 1)}
								title={date(days - i - 1) + " · " + n + " reviews"}
								{...sx.props(styles.cell)}
								style={{ height: (100 * n) / max + "%", opacity: i === days - 1 ? 1 : 0.45 }}
							/>
						))}
					</div>
					<div {...sx.props(s.spread, s.muted)}>
						{date(days - 1)}
						<span>Today · {daily.at(-1)}</span>
					</div>
				</section>
				<section {...sx.props(s.panel)}>
					<strong>Days studied · last 12 months</strong>
					<div {...sx.props(styles.heat)}>
						{data.calendar.map((n, i) => (
							<div
								key={date(364 - i)}
								title={date(364 - i) + " · " + n + " reviews"}
								{...sx.props(styles.cell)}
								style={{ aspectRatio: "1", opacity: n ? Math.min(1, 0.3 + Math.log2(n + 1) / 8) : 0.09 }}
							/>
						))}
					</div>
					<span {...sx.props(s.muted)}>
						{data.calendar.filter(Boolean).length} days studied · {data.streak} day streak · Best {data.best}
					</span>
				</section>
				<section {...sx.props(s.panel)}>
					<strong>Retention by card age · Target {target.data ?? "—"}%</strong>
					{Object.entries(data.ages).map(([k, v]) => (
						<Meter key={k} label={k} {...v} />
					))}
					<span {...sx.props(s.muted)}>First attempt per card per study day. True retention excludes learning.</span>
				</section>
				<section {...sx.props(s.panel)}>
					<strong>Answers · {total} reviews</strong>
					{Object.entries(data.ratings).map(([k, n]) => (
						<Meter key={k} label={k[0]?.toUpperCase() + k.slice(1)} correct={n} count={total} />
					))}
				</section>
				<section {...sx.props(s.panel)}>
					<strong>Time of day · recall by hour</strong>
					<div {...sx.props(styles.bars)}>
						{data.hourly
							.map((bucket, h) => ({ ...bucket, h }))
							.map(({ count, correct, h }) => (
								<div
									{...sx.props(styles.cell)}
									key={h + "h"}
									title={h + ":00 · " + pct(correct, count) + " · " + count + " reviews"}
									style={{ height: count ? Math.max(2, (100 * correct) / count) + "%" : 0 }}
								/>
							))}
					</div>
					<div {...sx.props(s.spread, s.muted)}>
						{["00", "06", "12", "18", "23"].map((h) => (
							<span key={h}>{h}</span>
						))}
					</div>
				</section>
				<section {...sx.props(s.panel)}>
					<strong>Memory · {data.tracked} scheduled cards</strong>
					<span>Mean stability · {data.stability?.toFixed(1) ?? "—"} days</span>
					<span>Mean difficulty · {data.difficulty?.toFixed(1) ?? "—"} / 10</span>
					<span>Estimated recall now · {data.recall == null ? "—" : pct(data.recall, 1)}</span>
				</section>
			</div>
			{data.weakest.length > 0 && (
				<section {...sx.props(s.panel)}>
					<strong>Most missed · last {days} days</strong>
					{data.weakest.map(({ id: cardId, count, question }) => (
						<div key={cardId} {...sx.props(s.spread)}>
							<span>{question}</span>
							<strong>Again × {count}</strong>
						</div>
					))}
				</section>
			)}
			<section {...sx.props(s.panel)}>
				<ForecastChart deckId={deckId} />
			</section>
			<span {...sx.props(s.muted)}>
				Study days start at 4 am. Time includes {data.timed} timed reviews. Earlier reviews without timing are excluded.
			</span>
		</Page>
	);
}
