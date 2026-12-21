import { tokens as t } from "@anche/ui/tokens.stylex";
import * as sx from "@stylexjs/stylex";
import type { ReactNode } from "react";
export const styles = sx.create({
	scroll: { overflow: "auto", flexGrow: 1 },
	page: {
		width: "min(1680px, calc(100% - 48px))",
		backgroundColor: t.bgSurface,
		borderRadius: t.r2xl,
		border: `1px solid ${t.line}`,
		boxSizing: "border-box",
		paddingInline: "clamp(16px,2.4vw,36px)",
		margin: "8px auto 28px",
		paddingBlock: "0 32px",
		display: "grid",
		gap: 24,
	},
	top: { minHeight: 72, borderBottom: `1px solid ${t.line}`, paddingBlock: 8, boxSizing: "border-box" },
	narrow: { maxWidth: 1040, width: "100%", marginInline: "auto", display: "grid", gap: 22 },
	split: {
		display: "grid",
		gridTemplateColumns: { default: "minmax(190px, 21%) minmax(0,1fr)", "@media (max-width: 1000px)": "minmax(0,1fr)" },
		alignItems: "start",
		gap: 24,
	},
	rail: {
		display: "grid",
		gap: 8,
		alignContent: "start",
		padding: 16,
		backgroundColor: t.bgSubtle,
		borderRadius: t.rLg,
	},
	nav: {
		display: "flex",
		alignItems: "center",
		justifyContent: "space-between",
		gap: 8,
		padding: 12,
		border: 0,
		borderRadius: t.rMd,
		backgroundColor: { default: "transparent", ":hover": t.bgMuted },
		font: "inherit",
		cursor: "pointer",
		color: t.text2,
		overflowWrap: "anywhere",
		textAlign: "left",
	},
	active: { backgroundColor: t.accentSoft, color: t.accentText, fontWeight: 600 },
	badge: {
		color: t.accentText,
		backgroundColor: t.accentSoft,
		fontWeight: 600,
		fontSize: 13,
		padding: "6px 12px",
		borderRadius: t.rFull,
	},
	title: { fontFamily: t.fontDisplay, fontSize: 25, letterSpacing: "-0.035em", margin: 0 },
	row: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: 12 },
	spread: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" },
	panel: {
		display: "grid",
		gap: 22,
		padding: "clamp(16px, 2vw, 28px)",
		backgroundColor: t.bgSurface,
		borderRadius: t.rLg,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: t.line,

		minWidth: 0,
	},
	field: {
		width: "100%",
		boxSizing: "border-box",
		padding: 14,
		backgroundColor: t.bgSurface,
		color: t.text1,
		fontFamily: t.fontSans,
		fontSize: 16,
		lineHeight: 1.55,
		borderRadius: t.rMd,
		border: `1px solid ${t.lineStrong}`,
		resize: "vertical",
		marginTop: 8,
	},
	muted: { color: t.text2, fontSize: 14, lineHeight: 1.6 },
	question: {
		fontFamily: t.fontDisplay,
		fontSize: "clamp(24px, 2.4vw, 38px)",
		letterSpacing: "-0.025em",
		marginBlock: 20,
		whiteSpace: "pre-wrap",
		overflowWrap: "anywhere",
		userSelect: "text",
	},
	copy: { whiteSpace: "pre-wrap", overflowWrap: "anywhere", userSelect: "text", lineHeight: 1.65 },
	item: {
		display: "grid",
		gridTemplateColumns: "auto minmax(0,1fr) minmax(0,1fr) auto",
		alignItems: "center",
		gap: 16,
		paddingBlock: 16,
		borderBottom: `1px solid ${t.line}`,
		overflowWrap: "anywhere",
	},
	grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(220px,100%),1fr))", gap: 16 },
});
export function Page({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
	return (
		<div {...sx.props(styles.scroll)}>
			<section {...sx.props(styles.page)}>
				<div {...sx.props(styles.spread, styles.top)}>
					<h1 {...sx.props(styles.title)}>{title}</h1>
					{actions}
				</div>
				{title === "Browse" || title === "Stats" ? children : <div {...sx.props(styles.narrow)}>{children}</div>}
			</section>
		</div>
	);
}
