import type { VisibleCard } from "../../shared/rpc.ts";
import { PublishCard } from "../visibleCard.ts";
import { IconButton, useToast } from "@anche/ui";
import { tokens } from "@anche/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Outlet, useRouterState } from "@tanstack/react-router";
import { PanelRight } from "lucide-react";
import { Activity, useEffect, useState } from "react";
import { useUndo } from "../queries.ts";
import { AgentPanel } from "./AgentPanel.tsx";
import { NavPill } from "./NavPill.tsx";
import { DRAG_REGION, NO_DRAG, withClass } from "./windowDrag.ts";

const styles = stylex.create({
	window: {
		display: "flex",
		height: "100%",
		backgroundColor: tokens.bgApp,
		color: tokens.text1,
		fontFamily: tokens.fontSans,
	},
	app: { display: "flex", flexDirection: "column", flexGrow: 1, minWidth: 0 },
	// The left side stays empty: macOS draws the window's traffic lights there.
	reviewTitle: { margin: 0, fontWeight: 500, fontSize: 14, color: tokens.text2 },
	titleBar: { display: "flex", alignItems: "center", flexShrink: 0, height: 52, padding: "0 10px 0 20px" },
	side: { display: "flex", alignItems: "center", flexGrow: 1, flexBasis: 0 },
	end: { justifyContent: "flex-end" },
	page: { display: "flex", flexDirection: "column", flexGrow: 1, minHeight: 0 },
});

function isTextEntry(target: EventTarget | null): boolean {
	return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

/** ⌘Z reverts the last change anywhere in the app, except while the user is typing. */
function useUndoShortcut(): void {
	const undo = useUndo();
	const toast = useToast();
	const runUndo = undo.mutate;

	useEffect(() => {
		function onKeyDown(event: KeyboardEvent) {
			if (event.key !== "z" || !event.metaKey || event.shiftKey || isTextEntry(event.target)) return;
			event.preventDefault();
			runUndo(undefined, {
				onSuccess: (result) => {
					toast.show({ message: result.kind === "undone" ? `Undone: ${result.summary}` : "Nothing to undo" });
				},
			});
		}
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	}, [runUndo, toast]);
}

/** The frame around every page: the title bar with the navigation, the page, and the agent panel. */
export function AppShell() {
	// Preserve the draft and conversation when the panel is hidden.
	const [card, publish] = useState<VisibleCard | null>(null);
	const [agentPanelOpen, setAgentPanelOpen] = useState(false);
	const reviewing = useRouterState({ select: (s) => s.location.pathname.startsWith("/review/") });
	useUndoShortcut();

	return (
		<div {...stylex.props(styles.window)}>
			<div {...stylex.props(styles.app)}>
				<header {...withClass(stylex.props(styles.titleBar), DRAG_REGION)}>
					<div {...stylex.props(styles.side)} />
					{reviewing ? <h1 {...stylex.props(styles.reviewTitle)}>Anche · Review</h1> : <NavPill />}
					<div {...stylex.props(styles.side, styles.end)}>
						<span {...withClass({}, NO_DRAG)}>
							<IconButton
								icon={PanelRight}
								label="Toggle agent panel"
								aria-expanded={agentPanelOpen}
								onClick={() => setAgentPanelOpen((open) => !open)}
							/>
						</span>
					</div>
				</header>
				<main {...stylex.props(styles.page)}>
					<PublishCard value={publish}>
						<Outlet />
					</PublishCard>
				</main>
			</div>
			<Activity mode={agentPanelOpen ? "visible" : "hidden"}>
				<AgentPanel card={agentPanelOpen ? card : null} onClose={() => setAgentPanelOpen(false)} />
			</Activity>
		</div>
	);
}
