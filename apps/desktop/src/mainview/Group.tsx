import { Button, Dialog } from "@anche/ui";
import * as sx from "@stylexjs/stylex";
import { useState } from "react";
import type { DeckSummary } from "@anche/core";
import { useExecute } from "./queries.ts";
import { styles as s } from "./workspace.tsx";

export function Group({ decks, select }: { decks: DeckSummary[]; select: (id: string) => void }) {
	const roots = decks.filter((d) => !d.parentId);
	const [open, setOpen] = useState(false);
	const [name, setName] = useState("");
	const [ids, setIds] = useState<string[]>([]);
	const execute = useExecute();
	if (roots.length < 2) return null;
	return (
		<>
			<Button
				variant="ghost"
				onClick={() => {
					setOpen(true);
					setIds([]);
					setName("");
				}}
			>
				Group decks
			</Button>
			<Dialog open={open} onOpenChange={setOpen} title="Group decks">
				<section aria-label="Group decks" {...sx.props(s.panel)}>
					<strong>Study decks together</strong>
					<label>
						Parent deck
						<input
							{...sx.props(s.field)}
							placeholder="Interview Prep"
							value={name}
							onChange={(e) => setName(e.target.value)}
						/>
					</label>
					<div {...sx.props(s.row)}>
						{roots.map((d) => (
							<label key={d.id}>
								<input
									type="checkbox"
									checked={ids.includes(d.id)}
									onChange={(e) => setIds(e.target.checked ? [...ids, d.id] : ids.filter((x) => x !== d.id))}
								/>{" "}
								{d.name}
							</label>
						))}
					</div>
					<span {...sx.props(s.muted)}>
						Cards stay in their decks and keep their schedules. Delete the parent to ungroup its children.
					</span>
					<div {...sx.props(s.row)}>
						<Button onClick={() => setOpen(false)}>Cancel</Button>
						<Button
							variant="primary"
							disabled={!name.trim() || ids.length < 2 || execute.isPending}
							onClick={() =>
								execute.mutate(
									{ kind: "groupDecks", name, ids },
									{
										onSuccess: (r) => {
											if (r.kind === "applied" && r.created) {
												select(r.created.id);
												setOpen(false);
											}
										},
									},
								)
							}
						>
							Create parent
						</Button>
					</div>
					{(execute.isError || execute.data?.kind === "rejected") && (
						<span role="alert">Deck selection changed. Try again.</span>
					)}
				</section>
			</Dialog>
		</>
	);
}
