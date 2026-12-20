import { tokens as t } from "@anche/ui/tokens.stylex";
import * as sx from "@stylexjs/stylex";
import type { ReactNode } from "react";
export const styles = sx.create({
	scroll: { overflow: "auto", flexGrow: 1 },
	page: {
		width: "min(1120px, 90%)",
		margin: "0 auto",
		paddingBlock: "clamp(24px, 6vh, 96px)",
		display: "grid",
		gap: 24,
	},
	title: { fontFamily: t.fontDisplay, fontSize: 36, letterSpacing: "-0.035em", margin: 0 },
	row: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: 12 },
	spread: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" },
	panel: {
		display: "grid",
		gap: 22,
		padding: "clamp(20px, 3vw, 48px)",
		backgroundColor: t.bgSurface,
		borderRadius: t.rLg,
		border: `1px solid ${t.line}`,
		boxShadow: t.shadowCard,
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
		gridTemplateColumns: "auto 1fr 1fr auto",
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
				<div {...sx.props(styles.spread)}>
					<h1 {...sx.props(styles.title)}>{title}</h1>
					{actions}
				</div>
				{children}
			</section>
		</div>
	);
}
