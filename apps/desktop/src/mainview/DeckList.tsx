import { tokens } from "@anche/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { collection } from "./collection.ts";

const DECKS_QUERY_KEY = ["decks"];

const styles = stylex.create({
	panel: {
		display: "flex",
		flexDirection: "column",
		gap: 16,
		width: 480,
	},
	list: {
		display: "flex",
		flexDirection: "column",
		gap: 8,
		margin: 0,
		padding: 0,
		listStyle: "none",
	},
	deck: {
		display: "flex",
		justifyContent: "space-between",
		padding: 16,
		borderRadius: tokens.rLg,
		backgroundColor: tokens.bgSurface,
		color: tokens.text1,
	},
	counts: {
		color: tokens.text2,
	},
	empty: {
		margin: 0,
		color: tokens.text3,
		textAlign: "center",
	},
	form: {
		display: "flex",
		gap: 8,
	},
	input: {
		flexGrow: 1,
		padding: 8,
		borderRadius: tokens.rMd,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: tokens.lineControl,
		backgroundColor: tokens.bgSurface,
		color: tokens.text1,
	},
	button: {
		padding: "8px 16px",
		borderRadius: tokens.rMd,
		borderStyle: "none",
		backgroundColor: tokens.accent,
		color: tokens.onSolid,
	},
});

export function DeckList() {
	const queryClient = useQueryClient();
	const decks = useQuery({ queryKey: DECKS_QUERY_KEY, queryFn: () => collection.decks({}) });
	const [name, setName] = useState("");
	const createDeck = useMutation({
		mutationFn: (deckName: string) => collection.execute({ kind: "createDeck", name: deckName }),
		onSuccess: (result) => {
			if (result.kind !== "applied") return;
			setName("");
			return queryClient.invalidateQueries({ queryKey: DECKS_QUERY_KEY });
		},
	});

	function submit(event: FormEvent) {
		event.preventDefault();
		createDeck.mutate(name);
	}

	return (
		<section {...stylex.props(styles.panel)} aria-label="Decks">
			{decks.data?.length === 0 ? <p {...stylex.props(styles.empty)}>No decks yet.</p> : null}
			<ul {...stylex.props(styles.list)}>
				{decks.data?.map((deck) => (
					<li key={deck.id} {...stylex.props(styles.deck)}>
						<span>{deck.name}</span>
						<span {...stylex.props(styles.counts)}>
							{deck.due.new} new · {deck.due.learning} learning · {deck.due.review} to review
						</span>
					</li>
				))}
			</ul>
			<form {...stylex.props(styles.form)} onSubmit={submit}>
				<input
					{...stylex.props(styles.input)}
					aria-label="New deck name"
					placeholder="New deck name"
					value={name}
					onChange={(event) => setName(event.target.value)}
				/>
				<button {...stylex.props(styles.button)} type="submit">
					Create deck
				</button>
			</form>
		</section>
	);
}
