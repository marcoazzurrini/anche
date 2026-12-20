import * as stylex from "@stylexjs/stylex";
import { tokens } from "./tokens.stylex.ts";

const styles = stylex.create({
	key: {
		display: "flex",
		alignItems: "center",
		justifyContent: "center",
		boxSizing: "border-box",
		minWidth: 22,
		height: 22,
		padding: "0 6px",
		borderRadius: tokens.rSm,
		fontFamily: tokens.fontMono,
		fontWeight: 500,
		fontSize: 11,
		lineHeight: "16px",
		whiteSpace: "nowrap",
	},
	plain: {
		backgroundColor: tokens.bgSurface,
		color: tokens.text2,
		borderWidth: 1,
		borderBottomWidth: 2,
		borderStyle: "solid",
		borderColor: tokens.lineControl,
	},
	onInverse: { backgroundColor: tokens.keyInverseBg, color: tokens.textInverse },
});

export type KbdProps = {
	/** The key as printed on the keyboard, such as "↵" or "⌘Z". */
	children: string;
	/** The surface the key sits on: a light surface, or the dark surface of a primary button or a toast. */
	surface?: "plain" | "onInverse";
};

/**
 * Prints the key that triggers a control. It is decoration for sighted users
 * and is hidden from screen readers; the caller wires the key itself.
 */
export function Kbd({ children, surface = "plain" }: KbdProps) {
	return (
		<kbd aria-hidden="true" {...stylex.props(styles.key, styles[surface])}>
			{children}
		</kbd>
	);
}
