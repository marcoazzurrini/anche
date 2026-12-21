import { Group } from "../Group.tsx";
import type { DeckSummary } from "@anche/core";
import { Button, text } from "@anche/ui";
import { tokens } from "@anche/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useNavigate } from "@tanstack/react-router";
import { Download, FastForward, Layers, Play, Plus, Upload } from "lucide-react";
import { type ReactNode, useState } from "react";
import { countOf } from "../format.ts";
import { useDecks, useForecast } from "../queries.ts";
import { DeckNameDialog } from "./DeckNameDialog.tsx";
import { DeckTable } from "./DeckTable.tsx";
import { usePageKey } from "./usePageKey.ts";

const styles = stylex.create({
	body: {
		display: "flex",
		flexDirection: "column",
		alignItems: "center",
		flexGrow: 1,
		minHeight: 0,
		gap: 28,
		padding: "8px 24px 28px",
		overflowY: "auto",
	},
	centre: {
		display: "flex",
		flexDirection: "column",
		alignItems: "center",
		justifyContent: "safe center",
		flexGrow: 1,
		boxSizing: "border-box",
		gap: 40,
		width: "100%",
		maxWidth: 960,
		paddingBottom: "clamp(0px, 12vh, 120px)",
	},
	heading: { display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center" },
	title: { margin: 0, color: tokens.text1 },
	lead: { margin: 0, color: tokens.text2 },
	actions: { display: "flex", alignItems: "center", flexWrap: "wrap", justifyContent: "center", gap: 10 },
	bottom: { display: "flex", alignItems: "center", flexShrink: 0, gap: 8 },
	empty: {
		display: "flex",
		flexDirection: "column",
		alignItems: "center",
		justifyContent: "center",
		boxSizing: "border-box",
		gap: 20,
		width: "100%",
		minHeight: 360,
		padding: 24,
		borderRadius: tokens.r2xl,
		borderWidth: 2,
		borderStyle: "dashed",
		borderColor: tokens.lineControl,
		backgroundColor: tokens.bgSubtle,
	},
	emptyGlyph: {
		display: "flex",
		alignItems: "center",
		justifyContent: "center",
		width: 64,
		height: 64,
		borderRadius: 20,
		backgroundColor: tokens.bgSurface,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: tokens.line,
		color: tokens.text2,
	},
	emptyNote: { margin: 0, color: tokens.text2, textAlign: "center" },
});

function Heading({ title, lead }: { title: string; lead: string }) {
	return (
		<div {...stylex.props(styles.heading)}>
			<h1 {...stylex.props(text.displayXl, styles.title)}>{title}</h1>
			<p {...stylex.props(text.lead, styles.lead)}>{lead}</p>
		</div>
	);
}

function dueTotal(deck: DeckSummary): number {
	return deck.due.new + deck.due.learning + deck.due.review;
}

/** The first screen of a new collection: what a deck is, and the ways to get one. */
function FirstRun({ onCreate }: { onCreate: () => void }) {
	const navigate = useNavigate();
	usePageKey("Enter", onCreate);
	return (
		<div {...stylex.props(styles.centre)}>
			<Heading title="No decks yet" lead="A deck is a set of cards on one subject. Create one, or bring cards in." />
			<div {...stylex.props(styles.empty)}>
				<span {...stylex.props(styles.emptyGlyph)}>
					<Layers size={28} aria-hidden="true" />
				</span>
				<div {...stylex.props(styles.actions)}>
					<Button variant="primary" size="lg" lead={Plus} keyHint="↵" onClick={onCreate}>
						Create deck
					</Button>

					<Button size="lg" lead={Upload} onClick={() => void navigate({ to: "/import" })}>
						Import file
					</Button>
					<Button variant="ghost" size="lg" lead={Download} onClick={() => void navigate({ to: "/starters" })}>
						Get decks
					</Button>
				</div>
				<p {...stylex.props(text.small, styles.emptyNote)}>
					Preview an Anki package or two-column text file before adding cards.
				</p>
			</div>
		</div>
	);
}

type DeckListProps = {
	decks: DeckSummary[];
	selectedDeckId: string | null;
	onSelect: (deckId: string) => void;
};

/** The deck list with its heading and main action, for a day with cards due or a day that is done. */
function DeckList({ decks, selectedDeckId, onSelect }: DeckListProps) {
	const navigate = useNavigate();
	// The second study day of the forecast is tomorrow.
	const forecast = useForecast({ days: 2 });
	const reviewsDue = decks.filter((d) => !d.parentId).reduce((total, deck) => total + deck.due.review, 0);
	const newCards = decks.filter((d) => !d.parentId).reduce((total, deck) => total + deck.due.new, 0);
	const somethingDue = decks.some((deck) => dueTotal(deck) > 0);
	const selected = decks.find((deck) => deck.id === selectedDeckId) ?? null;
	const canStudy = selected !== null && dueTotal(selected) > 0;

	function study(deck: DeckSummary | null) {
		if (deck !== null && dueTotal(deck) > 0) void navigate({ to: "/review/$deckId", params: { deckId: deck.id } });
	}
	usePageKey("Enter", () => study(selected));

	let heading: ReactNode;
	if (somethingDue) {
		const plusNew = newCards > 0 ? `Plus ${countOf(newCards, "new card")}. ` : "";
		heading = <Heading title={`${countOf(reviewsDue, "review")} due today`} lead={`${plusNew}Pick a deck to start.`} />;
	} else {
		const tomorrow = forecast.data?.[1];
		const lead =
			tomorrow === undefined
				? " "
				: tomorrow === 0
					? "No reviews are due tomorrow."
					: `${countOf(tomorrow, "review is", "reviews are")} due tomorrow.`;
		heading = <Heading title="You are done for today" lead={lead} />;
	}

	return (
		<div {...stylex.props(styles.centre)}>
			{heading}
			<DeckTable
				decks={decks}
				selectedDeckId={selectedDeckId}
				onSelect={onSelect}
				onOpen={(deckId) => void navigate({ to: "/decks/$deckId", params: { deckId } })}
				onStudy={(deckId) => study(decks.find((deck) => deck.id === deckId) ?? null)}
			/>
			<div {...stylex.props(styles.actions)}>
				{somethingDue ? (
					<Button
						variant="primary"
						size="lg"
						lead={Play}
						keyHint="↵"
						disabled={!canStudy}
						onClick={() => study(selected)}
					>
						{selected === null ? "Study" : `Study ${selected.name}`}
					</Button>
				) : (
					<>
						<Button
							size="lg"
							lead={FastForward}
							disabled={!selected?.cardCount}
							onClick={() => selected && void navigate({ to: "/practice/$deckId", params: { deckId: selected.id } })}
						>
							Study ahead
						</Button>
						<Button variant="ghost" size="lg" lead={Plus} onClick={() => void navigate({ to: "/add" })}>
							Add cards
						</Button>
					</>
				)}
			</div>
		</div>
	);
}

/**
 * Home. Shows what is due in every deck, or tells a new user how to get a
 * first deck.
 */
export function DecksPage() {
	const navigate = useNavigate();
	const decks = useDecks();
	const [creating, setCreating] = useState(false);
	const [chosenDeckId, setChosenDeckId] = useState<string | null>(null);

	if (decks.data === undefined) {
		return decks.isError ? (
			<p {...stylex.props(text.body, styles.lead, styles.body)}>The decks could not be loaded.</p>
		) : null;
	}

	// Until the user picks a deck, the first one with cards due is selected.
	const selectedDeckId =
		decks.data.find((deck) => deck.id === chosenDeckId)?.id ??
		decks.data.find((deck) => dueTotal(deck) > 0)?.id ??
		decks.data[0]?.id ??
		null;

	return (
		<div {...stylex.props(styles.body)}>
			{decks.data.length === 0 ? (
				<FirstRun onCreate={() => setCreating(true)} />
			) : (
				<>
					<DeckList decks={decks.data} selectedDeckId={selectedDeckId} onSelect={setChosenDeckId} />
					<div {...stylex.props(styles.bottom)}>
						<Group decks={decks.data} select={setChosenDeckId} />
						<Button variant="ghost" lead={Download} onClick={() => void navigate({ to: "/starters" })}>
							Get decks
						</Button>
						<Button variant="ghost" lead={Plus} onClick={() => setCreating(true)}>
							Create deck
						</Button>
						<Button variant="ghost" lead={Upload} onClick={() => void navigate({ to: "/import" })}>
							Import file
						</Button>
					</div>
				</>
			)}
			<DeckNameDialog
				intent={creating ? { kind: "create" } : null}
				onClose={() => setCreating(false)}
				onDone={setChosenDeckId}
			/>
		</div>
	);
}
