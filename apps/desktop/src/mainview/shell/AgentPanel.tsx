import { IconButton, text } from "@anche/ui";
import { tokens } from "@anche/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { ArrowUp, AtSign, History, Mic, PanelRightClose, Plus, SquarePen } from "lucide-react";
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
	thread: { flexGrow: 1, minHeight: 0 },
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
		color: tokens.textDisabled,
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
		"::placeholder": { color: tokens.textDisabled },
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
		color: tokens.textDisabled,
	},
});

/**
 * The agent's side of the window. The agent is not built yet, so this is
 * only its frame: the thread is empty and every control except Close is
 * disabled.
 */
export function AgentPanel({ onClose }: { onClose: () => void }) {
	return (
		<aside aria-label="Agent" {...stylex.props(styles.panel)}>
			<header {...withClass(stylex.props(styles.header), DRAG_REGION)}>
				<h2 {...stylex.props(text.labelStrong, styles.title)}>New chat</h2>
				<span {...stylex.props(styles.spacer)} />
				<div {...withClass(stylex.props(styles.actions), NO_DRAG)}>
					<IconButton icon={History} label="Chat history" size="sm" disabled />
					<IconButton icon={SquarePen} label="New chat" size="sm" disabled />
					<IconButton icon={PanelRightClose} label="Close agent panel" size="sm" onClick={onClose} />
				</div>
			</header>
			<div {...stylex.props(styles.thread)} />
			<div {...stylex.props(styles.footer)}>
				<fieldset disabled {...stylex.props(styles.composer)}>
					<div {...stylex.props(styles.context)}>
						<span {...stylex.props(text.captionStrong, styles.chip)}>
							<AtSign size={12} aria-hidden="true" />
							All decks
						</span>
					</div>
					<textarea aria-label="Message to the agent" placeholder="Ask, or say what to change" {...stylex.props(styles.input)} />
					<div {...stylex.props(styles.tools)}>
						<IconButton icon={Plus} label="Attach" size="sm" disabled />
						<span {...stylex.props(styles.spacer)} />
						<IconButton icon={Mic} label="Dictate" size="sm" disabled />
						<button type="button" aria-label="Send" {...stylex.props(styles.send)}>
							<ArrowUp size={16} aria-hidden="true" />
						</button>
					</div>
				</fieldset>
			</div>
		</aside>
	);
}
