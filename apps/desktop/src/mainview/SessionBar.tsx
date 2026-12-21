import type { DeckSummary } from "@anche/core";
import { Button, Dialog, IconButton, Kbd, Menu, useToast } from "@anche/ui";
import { tokens as t } from "@anche/ui/tokens.stylex";
import * as sx from "@stylexjs/stylex";
import { Clock, Ellipsis, Flag, FlagOff, Pencil, Undo2, X, Pause, LogOut } from "lucide-react";
import { useEffect, useState } from "react";
import type { StudyCardMessage } from "../shared/rpc.ts";
import { useExecute, useUndo } from "./queries.ts";
import { Editor } from "./Library.tsx";

const b = sx.create({
	bar: {
		display: "flex",
		alignItems: "center",
		flexWrap: "wrap",
		justifyContent: "space-between",
		gap: 16,
		padding: "0 14px",
		minHeight: 64,
		backgroundColor: t.bgSurface,
		borderRadius: 20,
		boxShadow: t.shadowCard,
		fontSize: 14,
		fontVariantNumeric: "tabular-nums",
		"@container (max-width: 930px)": { paddingBlock: 10, gap: 8 },
	},
	side: { display: "flex", alignItems: "center", gap: 8, flex: "1 1 0", minWidth: 0 },
	right: { justifyContent: "flex-end", flex: "1 0 0", "@container (max-width: 930px)": { flex: "0 0 auto" } },
	deck: { fontSize: 16, fontWeight: 600, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" },
	divider: { height: 24, width: 1, backgroundColor: t.lineStrong, marginInline: 4, flexShrink: 0 },
	center: {
		display: "flex",
		gap: 16,
		alignItems: "center",
		whiteSpace: "nowrap",
		"@container (max-width: 930px)": { order: 3, width: "100%" },
	},
	track: {
		width: 200,
		height: 6,
		borderRadius: t.rFull,
		backgroundColor: t.bgMuted,
		overflow: "hidden",
		"@container (max-width: 1050px)": { width: 120 },
		"@container (max-width: 930px)": { flexGrow: 1 },
	},
	fill: { backgroundColor: t.accent, height: "100%", borderRadius: t.rFull },
	counters: { display: "flex", gap: 4 },
	count: { display: "flex", alignItems: "center", gap: 8, minWidth: 44, justifyContent: "flex-end", fontWeight: 600 },
	dot: { width: 6, height: 6, borderRadius: t.rFull, display: "inline-block" },
	new: { backgroundColor: t.stateNew },
	learning: { backgroundColor: t.stateLearning },
	review: { backgroundColor: t.stateReview },
	time: {
		display: "flex",
		alignItems: "center",
		gap: 6,
		color: t.text2,
		"@container (max-width: 560px)": { display: "none" },
	},
	edit: { maxHeight: "70vh", overflow: "auto" },
});
export function StateDot({ status }: { status: keyof DeckSummary["due"] }) {
	return <span aria-hidden="true" {...sx.props(b.dot, b[status])} />;
}
function Timer({ start }: { start: number }) {
	const [seconds, set] = useState(() => Math.floor((Date.now() - start) / 1000));
	useEffect(() => {
		const timer = setInterval(() => set(Math.floor((Date.now() - start) / 1000)), 1000);
		return () => clearInterval(timer);
	}, [start]);
	return (
		<span {...sx.props(b.time)}>
			<Clock size={14} />
			{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
		</span>
	);
}
export function SessionBar({
	card,
	deck,
	start,
	done,
	exit,
	locked,
}: {
	card: StudyCardMessage;
	deck: DeckSummary;
	start: number;
	done: number;
	exit: () => void;

	locked: boolean;
}) {
	const [editing, edit] = useState(false);
	const execute = useExecute(),
		undo = useUndo(),
		toast = useToast();
	const tags = card.tags.split(/\s+/).filter(Boolean);
	const flagged = tags.includes("flagged");
	const total = done + Math.max(1, deck.due.new + deck.due.learning + deck.due.review);
	const disabled = locked || execute.isPending || undo.isPending;
	function toggleFlag() {
		execute.mutate({
			kind: "editNote",
			noteId: card.noteId,
			content: card.content,
			tags: (flagged ? tags.filter((tag) => tag !== "flagged") : [...tags, "flagged"]).join(" "),
		});
	}
	return (
		<header aria-label="Review session" {...sx.props(b.bar)}>
			<div {...sx.props(b.side)}>
				<IconButton icon={X} label="End session" onClick={exit} />
				<Kbd>Esc</Kbd>
				<span {...sx.props(b.divider)} />
				<span title={deck.name} {...sx.props(b.deck)}>
					{deck.name}
				</span>
			</div>
			<div {...sx.props(b.center)}>
				<span>
					{done + 1} of {total}
				</span>
				<div
					role="progressbar"
					aria-label="Session progress"
					aria-valuenow={done}
					aria-valuemax={total}
					{...sx.props(b.track)}
				>
					<div {...sx.props(b.fill)} style={{ width: (100 * done) / total + "%" }} />
				</div>
				<div {...sx.props(b.counters)}>
					{(["new", "learning", "review"] as const).map((k) => (
						<span key={k} title={deck.due[k] + " " + k} aria-label={deck.due[k] + " " + k} {...sx.props(b.count)}>
							<StateDot status={k} />
							{deck.due[k]}
						</span>
					))}
				</div>
			</div>
			<div {...sx.props(b.side, b.right)}>
				<Timer start={start} />
				<span {...sx.props(b.divider)} />
				<IconButton
					icon={Undo2}
					label="Undo last change"
					disabled={disabled || !done}
					onClick={() =>
						void undo
							.mutateAsync()
							.then((r) => {
								if (r.kind === "undone") {
									toast.show({ message: "Undone: " + r.summary });
								}
							})
							.catch(() => undefined)
					}
				/>
				<IconButton icon={Pencil} label="Edit note" disabled={disabled} onClick={() => edit(true)} />
				<IconButton
					icon={flagged ? FlagOff : Flag}
					aria-pressed={flagged}
					label={flagged ? "Remove flag" : "Flag note"}
					disabled={disabled}
					onClick={toggleFlag}
				/>
				<Menu
					trigger={<IconButton icon={Ellipsis} disabled={disabled} label="More actions" />}
					entries={[
						{
							kind: "action",
							label: "Suspend card",
							icon: Pause,
							onSelect: () => execute.mutate({ kind: "suspend", cardId: card.id, suspended: true }),
						},
						{ kind: "action", label: "End session", icon: LogOut, onSelect: exit },
					]}
				/>
			</div>
			<Dialog open={editing} onOpenChange={edit} title="Edit note">
				<div data-review-editor="" {...sx.props(b.edit)}>
					<Editor
						deckId={card.deckId}
						note={{ id: card.noteId, deckId: card.deckId, tags: card.tags, content: card.content, cards: [card] }}
						done={() => edit(false)}
					/>
					<Button onClick={() => edit(false)}>Cancel</Button>
				</div>
			</Dialog>
			{(execute.isError || execute.data?.kind === "rejected" || undo.isError) && (
				<span role="alert">Could not update this card.</span>
			)}
		</header>
	);
}
