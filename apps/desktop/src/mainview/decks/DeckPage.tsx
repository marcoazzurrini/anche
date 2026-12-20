import type { CardView } from "@anche/core";
import { Badge, Button, IconButton, Menu, StatTile, TabPanel, Tabs, text, useToast } from "@anche/ui";
import { tokens } from "@anche/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { ArrowRight, ChevronRight, Ellipsis, Layers, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { DeckOverviewMessage } from "../../shared/rpc.ts";
import { countOf, formatCount, formatTimeAgo } from "../format.ts";
import { useDeckOverview, useExecute, useNotes, useUndo } from "../queries.ts";
import { DeckNameDialog } from "./DeckNameDialog.tsx";
import { ForecastChart } from "./ForecastChart.tsx";
import { usePageKey } from "./usePageKey.ts";

const styles = stylex.create({
	body: {
		display: "flex",
		flexDirection: "column",
		alignItems: "center",
		flexGrow: 1,
		minHeight: 0,
		padding: "8px 48px 28px",
	},
	main: {
		display: "flex",
		flexDirection: "column",
		flexGrow: 1,
		boxSizing: "border-box",
		width: "100%",
		maxWidth: 1760,
		minHeight: 0,
		borderRadius: tokens.r2xl,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: tokens.line,
		backgroundColor: tokens.bgSurface,
		overflow: "hidden",
	},
	topBar: {
		display: "flex",
		alignItems: "center",
		flexShrink: 0,
		gap: 16,
		height: 72,
		padding: "0 32px",
		borderBottomWidth: 1,
		borderBottomStyle: "solid",
		borderBottomColor: tokens.line,
	},
	crumbLink: {
		color: tokens.text2,
		textDecoration: "none",
		borderRadius: tokens.rSm,
		outline: "none",
		boxShadow: { default: null, ":focus-visible": tokens.shadowFocus },
	},
	crumbArrow: { flexShrink: 0, color: tokens.text3 },
	crumbHere: { flexGrow: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", color: tokens.text1 },
	scroll: { display: "flex", flexDirection: "column", flexGrow: 1, minHeight: 0, overflowY: "auto" },
	intro: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: 24, padding: "32px 32px 28px" },
	glyph: {
		display: "flex",
		alignItems: "center",
		justifyContent: "center",
		flexShrink: 0,
		width: 72,
		height: 72,
		borderRadius: 20,
		backgroundColor: tokens.emberSoft,
		color: tokens.emberText,
	},
	name: { flexGrow: 1, flexBasis: 0, minWidth: 200, margin: 0, color: tokens.text1, overflowWrap: "anywhere" },
	badges: { display: "flex", alignItems: "center", gap: 8 },
	tabList: { margin: "0 32px" },
	panel: { display: "flex", flexDirection: "column", flexGrow: 1, gap: 32, padding: 32 },
	tiles: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 24 },
	columns: { display: "flex", flexWrap: "wrap", flexGrow: 1, gap: 32 },
	wide: { display: "flex", flexDirection: "column", flexGrow: 1, flexShrink: 1, flexBasis: 480, minWidth: 0, gap: 32 },
	narrow: {
		display: "flex",
		flexDirection: "column",
		flexGrow: 1,
		flexShrink: 1,
		flexBasis: 420,
		maxWidth: 720,
		minWidth: 0,
		gap: 32,
	},
	card: {
		display: "flex",
		flexDirection: "column",
		minWidth: 0,
		padding: 24,
		borderRadius: 20,
		backgroundColor: tokens.bgSurface,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: tokens.line,
	},
	loose: { gap: 20 },
	tight: { gap: 8 },
	grow: { flexGrow: 1 },
	cardHeader: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 },
	cardTitle: { margin: 0, color: tokens.text1 },
	aside: { color: tokens.text2 },
	link: {
		display: "inline-flex",
		alignItems: "center",
		gap: 6,
		padding: 0,
		borderStyle: "none",
		borderRadius: tokens.rSm,
		backgroundColor: "transparent",
		color: tokens.textLink,
		cursor: "pointer",
		outline: "none",
		boxShadow: { default: null, ":focus-visible": tokens.shadowFocus },
	},
	rows: { display: "flex", flexDirection: "column", margin: 0, padding: 0, listStyle: "none" },
	row: {
		display: "flex",
		alignItems: "center",
		gap: 16,
		height: 48,
		borderTopWidth: { default: 1, ":first-child": 0 },
		borderTopStyle: "solid",
		borderTopColor: tokens.line,
	},
	question: {
		flexShrink: 0,
		width: "clamp(120px, 30%, 220px)",
		overflow: "hidden",
		textOverflow: "ellipsis",
		color: tokens.text1,
	},
	answer: { flexGrow: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", color: tokens.text2 },
	trail: { flexShrink: 0, color: tokens.text3 },
	nothing: { margin: 0, color: tokens.text2 },
	legend: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: 16, color: tokens.text2 },
	legendKey: { display: "flex", alignItems: "center", gap: 6 },
	dot: { width: 8, height: 8, borderRadius: tokens.rFull },
	maturityBar: {
		display: "flex",
		gap: 2,
		height: 16,
		borderRadius: tokens.rFull,
		overflow: "hidden",
		backgroundColor: tokens.bgMuted,
	},
	share: (cards: number) => ({ flexGrow: cards, flexBasis: 0 }),
	mature: { backgroundColor: tokens.stateReview },
	young: { backgroundColor: tokens.stateReview, opacity: 0.4 },
	youngDot: { backgroundColor: tokens.successLine },
	new: { backgroundColor: tokens.stateNew },
	missing: {
		display: "flex",
		flexDirection: "column",
		alignItems: "center",
		justifyContent: "center",
		flexGrow: 1,
		gap: 8,
		textAlign: "center",
	},
});

type CardSectionProps = {
	title: string;
	aside?: ReactNode;
	spacing: "loose" | "tight";
	grow?: boolean;
	children: ReactNode;
};

function CardSection({ title, aside, spacing, grow = false, children }: CardSectionProps) {
	return (
		<section aria-label={title} {...stylex.props(styles.card, styles[spacing], grow && styles.grow)}>
			<div {...stylex.props(styles.cardHeader)}>
				<h2 {...stylex.props(text.bodyStrong, text.noWrap, styles.cardTitle)}>{title}</h2>
				{aside}
			</div>
			{children}
		</section>
	);
}

/** One card as a line: its question, its answer, and a short fact at the end. */
function CardRows({ cards, empty }: { cards: (CardView & { trail?: string })[]; empty: string }) {
	if (cards.length === 0) return <p {...stylex.props(text.small, styles.nothing)}>{empty}</p>;
	return (
		<ul {...stylex.props(styles.rows)}>
			{cards.map((card) => (
				<li key={card.id} {...stylex.props(styles.row)}>
					<span {...stylex.props(text.labelStrong, text.noWrap, styles.question)}>{card.question}</span>
					<span {...stylex.props(text.small, text.noWrap, styles.answer)}>{card.answer}</span>
					{card.trail === undefined ? null : (
						<span {...stylex.props(text.caption, text.noWrap, styles.trail)}>{card.trail}</span>
					)}
				</li>
			))}
		</ul>
	);
}

function Maturity({ maturity }: { maturity: DeckOverviewMessage["maturity"] }) {
	const parts = [
		{ key: "mature", label: "Mature", cards: maturity.mature, bar: styles.mature, dot: styles.mature },
		{ key: "young", label: "Young", cards: maturity.young, bar: styles.young, dot: styles.youngDot },
		{ key: "new", label: "New", cards: maturity.new, bar: styles.new, dot: styles.new },
	];
	return (
		<CardSection
			title="Maturity"
			spacing="loose"
			aside={
				<div {...stylex.props(text.caption, styles.legend)}>
					{parts.map((part) => (
						<span key={part.key} {...stylex.props(text.noWrap, styles.legendKey)}>
							<span {...stylex.props(styles.dot, part.dot)} />
							{part.label} {formatCount(part.cards)}
						</span>
					))}
				</div>
			}
		>
			<div aria-hidden="true" {...stylex.props(styles.maturityBar)}>
				{parts.map((part) =>
					part.cards === 0 ? null : <span key={part.key} {...stylex.props(part.bar, styles.share(part.cards))} />,
				)}
			</div>
		</CardSection>
	);
}

type OverviewProps = {
	overview: DeckOverviewMessage;
	/** When the overview was read, for wording such as "2 h ago". */
	asOf: number;
	onShowCards: () => void;
};

function Overview({ overview, asOf, onShowCards }: OverviewProps) {
	const { deck, maturity } = overview;
	return (
		<div {...stylex.props(styles.panel)}>
			<div {...stylex.props(styles.tiles)}>
				<StatTile
					label="Total cards"
					value={formatCount(deck.cardCount)}
					note={`${formatCount(overview.cardsAddedThisWeek)} added this week`}
				/>
				<StatTile label="Mature" value={formatCount(maturity.mature)} note="interval of 21 days or more" />
				<StatTile label="Young" value={formatCount(maturity.young)} note="interval under 21 days" />
				<StatTile label="New" value={formatCount(maturity.new)} />
			</div>
			<div {...stylex.props(styles.columns)}>
				<div {...stylex.props(styles.wide)}>
					<section aria-label="Forecast" {...stylex.props(styles.card, styles.loose, styles.grow)}>
						<ForecastChart deckId={deck.id} />
					</section>
					<Maturity maturity={maturity} />
				</div>
				<div {...stylex.props(styles.narrow)}>
					<CardSection
						title="Recently added"
						spacing="tight"
						aside={
							<button type="button" onClick={onShowCards} {...stylex.props(text.label, text.noWrap, styles.link)}>
								All cards
								<ArrowRight size={14} aria-hidden="true" />
							</button>
						}
					>
						<CardRows
							cards={overview.recentlyAdded.map((card) => ({ ...card, trail: formatTimeAgo(card.addedAt, asOf) }))}
							empty="This deck has no cards yet."
						/>
					</CardSection>
					<CardSection
						title="Hardest cards"
						spacing="tight"
						grow
						aside={<span {...stylex.props(text.caption, text.noWrap, styles.aside)}>Most lapses</span>}
					>
						<CardRows
							cards={overview.hardestCards.map((card) => ({ ...card, trail: countOf(card.lapses, "lapse") }))}
							empty="No card has lapsed."
						/>
					</CardSection>
				</div>
			</div>
		</div>
	);
}

function AllCards({ deckId }: { deckId: string }) {
	const notes = useNotes(deckId);
	return (
		<div {...stylex.props(styles.panel)}>
			<CardSection title="Cards" spacing="tight">
				{notes.data === undefined ? null : (
					<CardRows cards={notes.data.flatMap((note) => note.cards)} empty="This deck has no cards yet." />
				)}
			</CardSection>
		</div>
	);
}

type DeckTab = "overview" | "cards" | "options";

function Deck({ overview, asOf }: { overview: DeckOverviewMessage; asOf: number }) {
	const { deck } = overview;
	const navigate = useNavigate();
	const execute = useExecute();
	const undo = useUndo();
	const toast = useToast();
	const [tab, setTab] = useState<DeckTab>("overview");
	const [renaming, setRenaming] = useState(false);
	const dueCards = deck.due.new + deck.due.learning + deck.due.review;

	function study() {
		if (dueCards > 0) void navigate({ to: "/review/$deckId", params: { deckId: deck.id } });
	}
	const addCard = () => {
		sessionStorage.setItem("deck", deck.id);
		void navigate({ to: "/add" });
	};
	usePageKey("Enter", study);
	usePageKey("n", addCard);

	async function deleteDeck() {
		// Awaited here, not in a mutation callback: the page unmounts as soon as the deck is gone, which drops callbacks.
		const result = await execute.mutateAsync({ kind: "deleteDeck", deckId: deck.id });
		if (result.kind !== "applied") return;
		void navigate({ to: "/" });
		toast.show({
			message: `Deck ${deck.name} deleted`,
			action: { label: "Undo", keyHint: "⌘Z", onSelect: () => undo.mutate() },
		});
	}

	return (
		<>
			<div {...stylex.props(styles.topBar)}>
				<Link to="/" {...stylex.props(text.displaySm, text.noWrap, styles.crumbLink)}>
					Decks
				</Link>
				<ChevronRight size={16} aria-hidden="true" {...stylex.props(styles.crumbArrow)} />
				<span {...stylex.props(text.displaySm, text.noWrap, styles.crumbHere)}>{deck.name}</span>
				<Menu
					trigger={<IconButton icon={Ellipsis} label="Deck actions" />}
					entries={[
						{ kind: "action", label: "Rename deck", icon: Pencil, onSelect: () => setRenaming(true) },
						{ kind: "separator" },
						{ kind: "action", label: "Delete deck", icon: Trash2, tone: "danger", onSelect: () => void deleteDeck() },
					]}
				/>
				<Button lead={Plus} keyHint="N" onClick={addCard}>
					Add card
				</Button>
				<Button variant="primary" lead={Play} keyHint="↵" disabled={dueCards === 0} onClick={study}>
					{`Study ${countOf(dueCards, "card")}`}
				</Button>
			</div>
			<div {...stylex.props(styles.scroll)}>
				<div {...stylex.props(styles.intro)}>
					<span {...stylex.props(styles.glyph)}>
						<Layers size={32} aria-hidden="true" />
					</span>
					<h1 {...stylex.props(text.displayXl, styles.name)}>{deck.name}</h1>
					<div {...stylex.props(styles.badges)}>
						<Badge tone="accent">{`${formatCount(deck.due.new)} new`}</Badge>
						<Badge tone="ember">{`${formatCount(deck.due.learning)} learning`}</Badge>
						<Badge tone="success">{`${formatCount(deck.due.review)} due`}</Badge>
					</div>
				</div>
				<Tabs
					value={tab}
					onValueChange={(value) => (value === "options" ? void navigate({ to: "/settings" }) : setTab(value))}
					listStyle={styles.tabList}
					items={[
						{ value: "overview", label: "Overview" },
						{ value: "cards", label: "Cards", count: formatCount(deck.cardCount) },

						{ value: "options", label: "Options" },
					]}
				>
					<TabPanel value="overview">
						<Overview overview={overview} asOf={asOf} onShowCards={() => setTab("cards")} />
					</TabPanel>
					<TabPanel value="cards">
						<AllCards deckId={deck.id} />
					</TabPanel>
				</Tabs>
			</div>
			<DeckNameDialog
				intent={renaming ? { kind: "rename", deckId: deck.id, currentName: deck.name } : null}
				onClose={() => setRenaming(false)}
			/>
		</>
	);
}

/** The page of one deck: what it holds, what is coming, and the actions on the deck itself. */
export function DeckPage() {
	const { deckId } = useParams({ from: "/decks/$deckId" });
	const overview = useDeckOverview(deckId);

	return (
		<div {...stylex.props(styles.body)}>
			<div {...stylex.props(styles.main)}>
				{overview.data === undefined ? null : overview.data === null ? (
					<div {...stylex.props(styles.missing)}>
						<h1 {...stylex.props(text.displaySm, styles.cardTitle)}>This deck no longer exists</h1>
						<Link to="/" {...stylex.props(text.label, styles.link)}>
							Back to Decks
						</Link>
					</div>
				) : (
					<Deck overview={overview.data} asOf={overview.dataUpdatedAt} />
				)}
			</div>
		</div>
	);
}
