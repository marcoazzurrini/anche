import * as stylex from "@stylexjs/stylex";
import { text } from "./text.ts";
import { tokens } from "./tokens.stylex.ts";

const styles = stylex.create({
	badge: {
		display: "inline-flex",
		alignItems: "center",
		flexShrink: 0,
		boxSizing: "border-box",
		gap: 6,
		height: 24,
		padding: "0 8px",
		borderRadius: tokens.rFull,
		borderWidth: 1,
		borderStyle: "solid",
		whiteSpace: "nowrap",
	},
	accent: { backgroundColor: tokens.accentSoft, color: tokens.accentText, borderColor: tokens.accentLine },
	ember: { backgroundColor: tokens.emberSoft, color: tokens.emberText, borderColor: tokens.emberLine },
	success: { backgroundColor: tokens.successSoft, color: tokens.successText, borderColor: tokens.successLine },
	dot: { width: 6, height: 6, borderRadius: tokens.rFull, backgroundColor: "currentColor" },
});

export type BadgeProps = {
	children: string;
	/** The colour family. The text must carry the meaning; the colour only supports it. */
	tone: "accent" | "ember" | "success";
};

/** A small coloured label with a dot, for a count or a state. */
export function Badge({ children, tone }: BadgeProps) {
	return (
		<span {...stylex.props(text.captionStrong, styles.badge, styles[tone])}>
			<span {...stylex.props(styles.dot)} />
			{children}
		</span>
	);
}
