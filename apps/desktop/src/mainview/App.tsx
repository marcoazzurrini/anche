import { tokens } from "@anche/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DeckList } from "./DeckList.tsx";

const TITLE_BAR_HEIGHT = 52;
/** Electrobun lets the user move the window by dragging any element with this class. */
const DRAG_REGION_CLASS = "electrobun-webkit-app-region-drag";

const styles = stylex.create({
	window: {
		display: "flex",
		flexDirection: "column",
		height: "100%",
		backgroundColor: tokens.bgApp,
		color: tokens.text1,
		fontFamily: tokens.fontSans,
	},
	titleBar: {
		display: "flex",
		alignItems: "center",
		justifyContent: "center",
		height: TITLE_BAR_HEIGHT,
		flexShrink: 0,
		fontSize: 13,
		fontWeight: 600,
		color: tokens.text2,
	},
	body: {
		display: "flex",
		flexGrow: 1,
		alignItems: "center",
		justifyContent: "center",
	},
});

export function App() {
	const titleBar = stylex.props(styles.titleBar);

	return (
		<div {...stylex.props(styles.window)}>
			<header {...titleBar} className={`${titleBar.className ?? ""} ${DRAG_REGION_CLASS}`}>
				Anche
			</header>
			<main {...stylex.props(styles.body)}>
				<DeckList />
			</main>
		</div>
	);
}
