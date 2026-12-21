import type { DeckSummary } from "@anche/core";
import { IconButton, text } from "@anche/ui";
import { tokens } from "@anche/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Settings2 } from "lucide-react";
import type { KeyboardEvent } from "react";
import { formatCount } from "../format.ts";

const styles = stylex.create({
	table: {
		display: "flex",
		flexDirection: "column",
		boxSizing: "border-box",
		width: "100%",
		padding: 12,
		borderRadius: tokens.r2xl,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: tokens.line,
		backgroundColor: tokens.bgSurface,
	},
	head: {
		display: "flex",
		alignItems: "center",
		gap: 8,
		height: 40,
		marginBottom: 8,
		padding: "0 16px",
		borderBottomWidth: 1,
		borderBottomStyle: "solid",
		borderBottomColor: tokens.line,
		color: tokens.text2,
	},
	// Lines up with the space a row keeps for its expand arrow and its trailing button.
	lead: { width: 24, flexShrink: 0 },
	trail: { display: "flex", alignItems: "center", justifyContent: "center", width: 40, flexShrink: 0 },
	name: { flexGrow: 1, flexBasis: 0, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", textAlign: "left" },
	count: { width: 96, flexShrink: 0, textAlign: "right" },
	list: { display: "flex", flexDirection: "column", margin: 0, padding: 0, listStyle: "none" },
	row: {
		display: "flex",
		alignItems: "center",
		gap: 8,
		height: 52,
		padding: "0 16px",
		borderRadius: tokens.rLg,
		backgroundColor: { default: "transparent", ":hover": tokens.bgSubtle },
	},
	selected: { backgroundColor: tokens.bgMuted },
	select: {
		display: "flex",
		alignItems: "center",
		alignSelf: "stretch",
		flexGrow: 1,
		minWidth: 0,
		gap: 8,
		padding: 0,
		borderStyle: "none",
		borderRadius: tokens.rMd,
		backgroundColor: "transparent",
		color: tokens.text1,
		cursor: "pointer",
		outline: "none",
		boxShadow: { default: null, ":focus-visible": tokens.shadowFocus },
	},
	zero: { fontWeight: 400, letterSpacing: "-0.1px", color: tokens.text3 },
	some: { letterSpacing: "-0.1px" },
	new: { color: tokens.stateNew },
	learning: { color: tokens.stateLearning },
	review: { color: tokens.stateReview },
});

function Count({ value, state }: { value: number; state: "new" | "learning" | "review" }) {
	return (
		<span
			{...stylex.props(
				text.bodyStrong,
				text.tabular,
				styles.count,
				value === 0 ? styles.zero : [styles.some, styles[state]],
			)}
		>
			{formatCount(value)}
		</span>
	);
}

export type DeckTableProps = {
	decks: DeckSummary[];
	/** The deck that the page's Study button would start. */
	selectedDeckId: string | null;
	onSelect: (deckId: string) => void;
	/** Called when the user asks for the page of a deck. */
	onOpen: (deckId: string) => void;
	/** Called when the user presses Enter on a deck. */
	onStudy: (deckId: string) => void;
};

/**
 * The list of decks with what is due in each today. One deck is selected at
 * a time: a click or the arrow keys select, Enter studies, and a double
 * click or the button on the selected row opens the deck's page.
 */
export function DeckTable({ decks, selectedDeckId, onSelect, onOpen, onStudy }: DeckTableProps) {
	function onKeyDown(event: KeyboardEvent<HTMLUListElement>) {
		const focusedDeckId = event.target instanceof HTMLElement ? event.target.dataset["deckId"] : undefined;
		if (event.key === "Enter" && focusedDeckId !== undefined) {
			event.preventDefault();
			onStudy(focusedDeckId);
			return;
		}
		const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
		if (step === 0) return;
		const next = decks[decks.findIndex((deck) => deck.id === selectedDeckId) + step];
		if (next === undefined) return;
		event.preventDefault();
		onSelect(next.id);
		event.currentTarget.querySelector<HTMLElement>(`[data-deck-id="${next.id}"]`)?.focus();
	}

	return (
		<section aria-label="Decks" {...stylex.props(styles.table)}>
			<div aria-hidden="true" {...stylex.props(text.columnHeading, text.noWrap, styles.head)}>
				<span {...stylex.props(styles.lead)} />
				<span {...stylex.props(styles.name)}>Deck</span>
				<span {...stylex.props(styles.count)}>New</span>
				<span {...stylex.props(styles.count)}>Learn</span>
				<span {...stylex.props(styles.count)}>Due</span>
				<span {...stylex.props(styles.trail)} />
			</div>
			{/* The arrow keys are a shortcut for the buttons inside, which stay reachable with Tab. */}
			<ul onKeyDown={onKeyDown} {...stylex.props(styles.list)}>
				{decks.map((deck) => {
					const selected = deck.id === selectedDeckId;
					return (
						<li key={deck.id} {...stylex.props(styles.row, selected && styles.selected)}>
							<button
								type="button"
								data-deck-id={deck.id}
								aria-pressed={selected}
								aria-label={`${deck.name}: ${deck.due.new} new, ${deck.due.learning} learning, ${deck.due.review} due`}
								onClick={() => onSelect(deck.id)}
								onDoubleClick={() => onOpen(deck.id)}
								{...stylex.props(styles.select)}
							>
								<span {...stylex.props(styles.lead)} />
								<span {...stylex.props(text.bodyStrong, text.noWrap, styles.name)}>
									{"　".repeat(deck.depth ?? 0)}
									{deck.parentId ? "↳ " : ""}
									{deck.name}
								</span>
								<Count value={deck.due.new} state="new" />
								<Count value={deck.due.learning} state="learning" />
								<Count value={deck.due.review} state="review" />
							</button>
							<span {...stylex.props(styles.trail)}>
								{selected ? (
									<IconButton icon={Settings2} label={`Open ${deck.name}`} size="sm" onClick={() => onOpen(deck.id)} />
								) : null}
							</span>
						</li>
					);
				})}
			</ul>
		</section>
	);
}
