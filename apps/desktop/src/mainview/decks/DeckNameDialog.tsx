import { Button, Dialog, TextField } from "@anche/ui";
import * as stylex from "@stylexjs/stylex";
import { type FormEvent, useState } from "react";
import { useExecute } from "../queries.ts";

const styles = stylex.create({
	form: { display: "flex", flexDirection: "column", gap: 20 },
	actions: { display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 4 },
});

export type DeckNameIntent = { kind: "create" } | { kind: "rename"; deckId: string; currentName: string };

const COPY = {
	create: { title: "Create deck", confirm: "Create deck" },
	rename: { title: "Rename deck", confirm: "Rename deck" },
} as const;

type FormProps = {
	intent: DeckNameIntent;
	onCancel: () => void;
	onDone: (deckId: string) => void;
};

function DeckNameForm({ intent, onCancel, onDone }: FormProps) {
	const execute = useExecute();
	const [name, setName] = useState(intent.kind === "rename" ? intent.currentName : "");
	const [error, setError] = useState<string>();

	function submit(event: FormEvent) {
		event.preventDefault();
		if (name.trim() === "") {
			setError("Enter a name for the deck.");
			return;
		}
		execute.mutate(
			intent.kind === "create"
				? { kind: "createDeck", name }
				: { kind: "renameDeck", deckId: intent.deckId, name },
			{
				onSuccess: (result) => {
					if (result.kind === "rejected") {
						setError(result.reason.kind === "deckNotFound" ? "This deck no longer exists." : "This name cannot be used.");
						return;
					}
					onDone(intent.kind === "rename" ? intent.deckId : (result.created?.id ?? ""));
				},
			},
		);
	}

	return (
		<form onSubmit={submit} {...stylex.props(styles.form)}>
			<TextField
				label="Deck name"
				value={name}
				onValueChange={(value) => {
					setName(value);
					setError(undefined);
				}}
				error={error}
				autoFocus
			/>
			<div {...stylex.props(styles.actions)}>
				<Button size="lg" keyHint="Esc" onClick={onCancel}>
					Cancel
				</Button>
				<Button type="submit" variant="primary" size="lg" keyHint="↵" disabled={execute.isPending}>
					{COPY[intent.kind].confirm}
				</Button>
			</div>
		</form>
	);
}

export type DeckNameDialogProps = {
	/** What the dialog is for, or null while it is closed. */
	intent: DeckNameIntent | null;
	onClose: () => void;
	/** Called with the deck's identifier once the deck has been created or renamed, before `onClose`. */
	onDone?: (deckId: string) => void;
};

/**
 * Asks for a deck name, then creates or renames the deck. A blank name is
 * reported next to the field and the dialog stays open.
 */
export function DeckNameDialog({ intent, onClose, onDone }: DeckNameDialogProps) {
	return (
		<Dialog
			open={intent !== null}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			title={COPY[intent?.kind ?? "create"].title}
		>
			{intent === null ? null : (
				<DeckNameForm
					intent={intent}
					onCancel={onClose}
					onDone={(deckId) => {
						onDone?.(deckId);
						onClose();
					}}
				/>
			)}
		</Dialog>
	);
}
