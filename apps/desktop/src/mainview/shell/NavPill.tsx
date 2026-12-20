import { text } from "@anche/ui";
import { tokens } from "@anche/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Link, useRouterState } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import { NO_DRAG, withClass } from "./windowDrag.ts";

const styles = stylex.create({
	pill: {
		display: "flex",
		alignItems: "center",
		flexShrink: 0,
		gap: 2,
		padding: 4,
		borderRadius: 14,
		backgroundColor: tokens.bgMuted,
	},
	item: {
		display: "flex",
		alignItems: "center",
		justifyContent: "center",
		boxSizing: "border-box",
		height: 36,
		padding: "0 16px",
		borderRadius: 10,
		color: tokens.text2,
		textDecoration: "none",
		whiteSpace: "nowrap",
		outline: "none",
		boxShadow: { default: null, ":focus-visible": tokens.shadowFocus },
	},
	active: { backgroundColor: tokens.bgRaised, boxShadow: tokens.shadowRaised, color: tokens.text1, fontWeight: 600 },
	divider: { width: 1, height: 20, margin: "0 6px", backgroundColor: tokens.line },
	square: { width: 36, padding: 0 },
});

const DESTINATIONS = [
	{ to: "/", label: "Decks" },
	{ to: "/add", label: "Add" },
	{ to: "/browse", label: "Browse" },
	{ to: "/stats", label: "Stats" },
] as const;

/** The page of one deck and a study session both belong to Decks. */
function isCurrent(destination: string, pathname: string): boolean {
	if (destination === "/") return pathname === "/" || pathname.startsWith("/decks/") || pathname.startsWith("/review/");
	return pathname.startsWith(destination);
}

/** The main navigation: the five destinations of the app in one small pill. */
export function NavPill() {
	const pathname = useRouterState({ select: (state) => state.location.pathname });
	const settingsCurrent = isCurrent("/settings", pathname);

	return (
		<nav aria-label="Main" {...withClass(stylex.props(styles.pill), NO_DRAG)}>
			{DESTINATIONS.map(({ to, label }) => {
				const current = isCurrent(to, pathname);
				return (
					<Link
						key={to}
						to={to}
						aria-current={current ? "page" : undefined}
						{...stylex.props(text.nav, styles.item, current && styles.active)}
					>
						{label}
					</Link>
				);
			})}
			<span {...stylex.props(styles.divider)} />
			<Link
				to="/settings"
				aria-label="Settings"
				aria-current={settingsCurrent ? "page" : undefined}
				{...stylex.props(styles.item, styles.square, settingsCurrent && styles.active)}
			>
				<Settings size={16} aria-hidden="true" />
			</Link>
		</nav>
	);
}
