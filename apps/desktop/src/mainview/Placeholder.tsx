import { text } from "@anche/ui";
import { tokens } from "@anche/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

const styles = stylex.create({
	page: { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", flexGrow: 1, gap: 10, paddingBottom: 120, textAlign: "center" },
	title: { margin: 0, color: tokens.text1 },
	note: { margin: 0, color: tokens.text2 },
});

/** Stands in for a screen that later work builds, so its route already exists. */
export function Placeholder({ title }: { title: string }) {
	return (
		<div {...stylex.props(styles.page)}>
			<h1 {...stylex.props(text.displayXl, styles.title)}>{title}</h1>
			<p {...stylex.props(text.lead, styles.note)}>This screen is not built yet.</p>
		</div>
	);
}
