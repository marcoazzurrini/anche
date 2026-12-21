import { useState, useEffect, useRef } from "react";
import { collection } from "../collection.ts";
import type { Reply, VisibleCard, ChatTitle } from "../../shared/rpc.ts";
import { useDestination } from "../Library.tsx";
import { useExecute } from "../queries.ts";
import { Button, IconButton, text } from "@anche/ui";
import { tokens } from "@anche/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { ArrowUp, AtSign, PanelRightClose, SquarePen } from "lucide-react";
import { DRAG_REGION, NO_DRAG, withClass } from "./windowDrag.ts";

const styles = stylex.create({
	panel: {
		display: "flex",
		flexDirection: "column",
		flexShrink: 0,
		boxSizing: "border-box",
		width: 680,
		maxWidth: "50%",
		backgroundColor: tokens.bgSurface,
		borderLeftWidth: 1,
		borderLeftStyle: "solid",
		borderLeftColor: tokens.lineStrong,
	},
	header: { display: "flex", alignItems: "center", flexShrink: 0, gap: 2, height: 52, padding: "0 10px 0 12px" },
	title: { margin: 0, padding: "0 10px", color: tokens.text1, letterSpacing: "-0.01em" },
	spacer: { flexGrow: 1 },
	actions: { display: "flex", alignItems: "center", gap: 2 },
	thread: {
		flexGrow: 1,
		minHeight: 0,
		overflow: "auto",
		padding: "16px 24px",
		lineHeight: 1.6,
		whiteSpace: "pre-wrap",
		overflowWrap: "anywhere",
		userSelect: "text",
	},
	footer: { flexShrink: 0, padding: "0 16px 14px" },
	composer: {
		display: "flex",
		flexDirection: "column",
		margin: 0,
		padding: 0,
		borderStyle: "none",
		borderRadius: 20,
		backgroundColor: tokens.bgSurface,
		boxShadow: `inset 0 0 0 1px ${tokens.lineStrong}, ${tokens.shadowCard}`,
	},
	context: { display: "flex", alignItems: "center", gap: 6, padding: "12px 12px 0" },
	chip: {
		display: "flex",
		alignItems: "center",
		gap: 5,
		height: 26,
		padding: "0 10px 0 8px",
		borderRadius: tokens.rFull,
		backgroundColor: tokens.bgMuted,
		color: tokens.text2,
		maxWidth: "100%",
		overflow: "hidden",
		whiteSpace: "nowrap",
	},
	input: {
		height: 58,
		padding: "12px 16px 22px",
		boxSizing: "border-box",
		borderStyle: "none",
		backgroundColor: "transparent",
		resize: "none",
		outline: "none",
		fontFamily: tokens.fontSans,
		fontSize: 15,
		lineHeight: "24px",
		letterSpacing: "-0.01em",
		color: tokens.text1,
		"::placeholder": { color: tokens.text2 },
	},
	tools: { display: "flex", alignItems: "center", gap: 2, padding: "0 10px 10px 8px" },
	send: {
		display: "flex",
		alignItems: "center",
		justifyContent: "center",
		width: 32,
		height: 32,
		padding: 0,
		borderStyle: "none",
		borderRadius: tokens.rFull,
		backgroundColor: tokens.bgMuted,
		color: tokens.text2,
	},
});

export function AgentPanel({ card, onClose }: { card: VisibleCard | null; onClose: () => void }) {
	const [id, choose] = useState("");
	const [chats, list] = useState<ChatTitle[]>([]);
	const log = useRef<HTMLDivElement>(null);
	const [error, fail] = useState("");
	const { deck, select } = useDestination();
	const [draft, set] = useState("");
	const [busy, wait] = useState(false);
	const [history, update] = useState<string[]>([]);
	const [cards, propose] = useState<Reply["cards"]>([]);
	useEffect(() => {
		if (id) return;
		let current = true;
		async function restore() {
			const items = await collection.chats({});
			const last = items[0];
			const messages = last ? await collection.transcript({ id: last.id }) : [];
			if (current) {
				list(items);
				update(messages);
				choose(last?.id ?? crypto.getRandomValues(new Uint32Array(4)).join("-"));
			}
		}
		void restore().catch(() => {
			if (current) fail("Could not load chat history.");
		});
		return () => {
			current = false;
		};
	}, [id]);
	const execute = useExecute();
	useEffect(() => {
		if ((history.length || busy) && log.current) log.current.scrollTop = log.current.scrollHeight;
	}, [history, busy]);
	async function switchChat(next: string) {
		wait(true);
		fail("");
		try {
			const messages = next ? await collection.transcript({ id: next }) : [];
			update(messages);
			choose(next || crypto.getRandomValues(new Uint32Array(4)).join("-"));
			propose([]);
			set("");
		} catch {
			fail("Could not open this chat.");
		} finally {
			wait(false);
		}
	}
	async function send() {
		if (!id || !draft.trim() || busy) return;
		fail("");
		const conversation = [...history, "You · " + draft];
		update(conversation);
		set("");
		wait(true);
		propose([]);
		try {
			const reply = await collection.ask({ id, prompt: draft, card });
			update([...conversation, "Claude · " + reply.message]);
			propose(reply.cards);
			list([
				{ id, title: chats.find((c) => c.id === id)?.title ?? draft.slice(0, 55) },
				...chats.filter((c) => c.id !== id),
			]);
		} catch {
			update(history);
			set(draft);
			fail("Claude couldn't respond. Check your Claude Code login and try again.");
		} finally {
			wait(false);
		}
	}
	return (
		<aside
			data-agent-work={draft || busy || cards.length ? "active" : undefined}
			aria-label="Agent"
			{...stylex.props(styles.panel)}
		>
			<header {...withClass(stylex.props(styles.header), DRAG_REGION)}>
				<div {...withClass(stylex.props(styles.title), NO_DRAG)}>
					<select
						aria-label="Chat history"
						value={id}
						disabled={busy || !!draft || !!cards.length}
						onChange={(e) => void switchChat(e.target.value)}
						style={{
							maxWidth: "min(320px, 24vw)",
							color: "inherit",
							background: "transparent",
							border: 0,
							font: "inherit",
						}}
					>
						{!chats.some((c) => c.id === id) && <option value={id}>New chat</option>}
						{chats.map((c) => (
							<option key={c.id} value={c.id}>
								{c.title}
							</option>
						))}
					</select>
				</div>
				<span {...stylex.props(styles.spacer)} />
				<div {...withClass(stylex.props(styles.actions), NO_DRAG)}>
					<IconButton
						icon={SquarePen}
						label="New chat"
						size="sm"
						disabled={busy || !id || !!draft}
						onClick={() => void switchChat("")}
					/>
					<IconButton icon={PanelRightClose} label="Close agent panel" size="sm" onClick={onClose} />
				</div>
			</header>
			<div {...stylex.props(styles.thread)} role="log" ref={log}>
				{history.length === 0
					? "Claude sees the current card when you send a message and can search your decks, check progress and suggest cards. Chats are saved on this Mac."
					: history.join("\n\n")}
				{error && <p role="alert">{error}</p>}
				{busy && <p>Thinking…</p>}
				{cards.length > 0 && (
					<>
						<ol>
							{cards
								.map((c, i) => ({ ...c, id: i }))
								.map((c) => (
									<li key={c.id}>
										{c.front} — {c.back}
									</li>
								))}
						</ol>
						{select}
						<Button
							disabled={!deck || execute.isPending}
							onClick={() =>
								deck &&
								execute.mutate(
									{ kind: "addNotes", deckId: deck.id, notes: cards.map((c) => ({ ...c, kind: "basic" })) },
									{
										onSuccess: (r) => {
											if (r.kind === "applied") {
												propose([]);
												update([...history, r.summary + " · ⌘Z to undo"]);
											}
										},
									},
								)
							}
						>
							{"Add " + cards.length + " cards"}
						</Button>
					</>
				)}
			</div>
			<div {...stylex.props(styles.footer)}>
				<fieldset disabled={busy} {...stylex.props(styles.composer)}>
					<div {...stylex.props(styles.context)}>
						<span title={card?.question} {...stylex.props(text.captionStrong, styles.chip)}>
							<AtSign size={12} aria-hidden="true" />
							{card
								? card.deck + (card.answer !== undefined ? " · Question and answer" : " · Question only")
								: "Collection"}
						</span>
					</div>
					<textarea
						aria-label="Message to the agent"
						value={draft}
						onChange={(e) => set(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
								e.preventDefault();
								void send();
							}
						}}
						placeholder="Ask Claude…"
						{...stylex.props(styles.input)}
					/>
					<div {...stylex.props(styles.tools)}>
						<span {...stylex.props(styles.spacer)} />
						<button
							type="button"
							aria-label="Send"
							disabled={!id || !draft.trim()}
							onClick={() => void send()}
							{...stylex.props(styles.send)}
						>
							<ArrowUp size={16} aria-hidden="true" />
						</button>
					</div>
				</fieldset>
			</div>
		</aside>
	);
}
