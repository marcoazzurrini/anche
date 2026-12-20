/**
 * The type scale of the design. Apply one of these to any element that shows
 * text, then add colour and layout in the caller.
 */
import * as stylex from "@stylexjs/stylex";
import { tokens } from "./tokens.stylex.ts";

export const text = stylex.create({
	/** Page headings. */
	displayXl: { fontFamily: tokens.fontDisplay, fontWeight: 600, fontSize: 40, lineHeight: "44px", letterSpacing: "-0.03em" },
	/** Dialog headings and large figures. */
	displayLg: { fontFamily: tokens.fontDisplay, fontWeight: 600, fontSize: 32, lineHeight: "38px", letterSpacing: "-0.025em" },
	/** Breadcrumbs and small headings. */
	displaySm: { fontFamily: tokens.fontDisplay, fontWeight: 600, fontSize: 20, lineHeight: "26px", letterSpacing: "-0.02em" },
	/** The sentence under a page heading. */
	lead: { fontFamily: tokens.fontSans, fontWeight: 400, fontSize: 18, lineHeight: "28px", letterSpacing: "-0.005em" },
	body: { fontFamily: tokens.fontSans, fontWeight: 400, fontSize: 16, lineHeight: "24px", letterSpacing: "-0.005em" },
	bodyStrong: { fontFamily: tokens.fontSans, fontWeight: 600, fontSize: 16, lineHeight: "24px", letterSpacing: "-0.01em" },
	/** Navigation entries. */
	nav: { fontFamily: tokens.fontSans, fontWeight: 500, fontSize: 15, lineHeight: "20px", letterSpacing: "-0.1px" },
	small: { fontFamily: tokens.fontSans, fontWeight: 400, fontSize: 14, lineHeight: "20px", letterSpacing: "-0.1px" },
	/** Button and field labels. */
	label: { fontFamily: tokens.fontSans, fontWeight: 500, fontSize: 14, lineHeight: "20px", letterSpacing: "-0.1px" },
	labelStrong: { fontFamily: tokens.fontSans, fontWeight: 600, fontSize: 14, lineHeight: "20px", letterSpacing: "-0.1px" },
	columnHeading: { fontFamily: tokens.fontSans, fontWeight: 500, fontSize: 13, lineHeight: "16px", letterSpacing: "0" },
	caption: { fontFamily: tokens.fontSans, fontWeight: 400, fontSize: 12, lineHeight: "16px", letterSpacing: "0" },
	captionStrong: { fontFamily: tokens.fontSans, fontWeight: 500, fontSize: 12, lineHeight: "16px", letterSpacing: "0" },
	/** Figures that must line up in columns. */
	tabular: { fontVariantNumeric: "tabular-nums" },
	noWrap: { whiteSpace: "nowrap" },
});
