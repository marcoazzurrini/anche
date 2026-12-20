import * as stylex from "@stylexjs/stylex";
import { text } from "./text.ts";
import { tokens } from "./tokens.stylex.ts";

const styles = stylex.create({
	tile: {
		display: "flex",
		flexDirection: "column",
		gap: 10,
		minWidth: 0,
		margin: 0,
		padding: 20,
		borderRadius: tokens.rXl,
		backgroundColor: tokens.bgSurface,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: tokens.line,
	},
	label: { color: tokens.text2 },
	value: {
		margin: 0,
		fontFamily: tokens.fontDisplay,
		fontWeight: 600,
		fontSize: 32,
		lineHeight: "36px",
		letterSpacing: "-0.03em",
		color: tokens.text1,
	},
	note: { margin: 0, color: tokens.text2, overflow: "hidden", textOverflow: "ellipsis" },
});

export type StatTileProps = {
	label: string;
	/** The figure, already formatted. */
	value: string;
	/** One short line that explains the figure. */
	note?: string;
};

/** One figure with its name. Place several in a grid. */
export function StatTile({ label, value, note }: StatTileProps) {
	return (
		<dl {...stylex.props(styles.tile)}>
			<dt {...stylex.props(text.captionStrong, text.noWrap, styles.label)}>{label}</dt>
			<dd {...stylex.props(text.tabular, text.noWrap, styles.value)}>{value}</dd>
			{note === undefined ? null : <dd {...stylex.props(text.caption, text.noWrap, styles.note)}>{note}</dd>}
		</dl>
	);
}
