import { Button as BaseButton } from "@base-ui/react/button";
import * as stylex from "@stylexjs/stylex";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { Kbd } from "./Kbd.tsx";
import { text } from "./text.ts";
import { tokens } from "./tokens.stylex.ts";

const styles = stylex.create({
	button: {
		display: "inline-flex",
		alignItems: "center",
		justifyContent: "center",
		flexShrink: 0,
		boxSizing: "border-box",
		gap: 8,
		borderStyle: "none",
		whiteSpace: "nowrap",
		textDecoration: "none",
		cursor: { default: "pointer", ":disabled": "default" },
		opacity: { default: 1, ":disabled": 0.45 },
		outline: "none",
		transitionProperty: "background-color, filter, box-shadow",
		transitionDuration: tokens.durFast,
		transitionTimingFunction: tokens.easeStandard,
	},
	md: { height: 40, padding: "0 16px", borderRadius: tokens.rLg },
	lg: { height: 48, padding: "0 20px", borderRadius: 14 },
	primary: {
		backgroundColor: tokens.bgInverse,
		color: tokens.textInverse,
		boxShadow: { default: tokens.shadowKeyDark, ":focus-visible": tokens.shadowFocus },
		filter: { default: null, ":hover:not(:disabled)": "brightness(1.25)" },
	},
	secondary: {
		backgroundColor: { default: tokens.bgSurface, ":hover:not(:disabled)": tokens.bgSubtle },
		color: tokens.text1,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: tokens.lineStrong,
		boxShadow: { default: tokens.shadowKey, ":focus-visible": tokens.shadowFocus },
	},
	ghost: {
		backgroundColor: { default: "transparent", ":hover:not(:disabled)": tokens.bgMuted },
		color: tokens.text1,
		boxShadow: { default: null, ":focus-visible": tokens.shadowFocus },
	},
	icon: { flexShrink: 0 },
});

const KEY_SURFACE = { primary: "onInverse", secondary: "plain", ghost: "plain" } as const;

export type ButtonProps = Omit<ComponentProps<typeof BaseButton>, "className" | "style" | "children"> & {
	children: string;
	/** primary is the one main action of a view. ghost is for rare actions. */
	variant?: "primary" | "secondary" | "ghost";
	/** lg is for the main actions of a page or a dialog. */
	size?: "md" | "lg";
	/** An icon before the label. */
	lead?: LucideIcon;
	/** The key that triggers the button, printed after the label. The caller wires the key. */
	keyHint?: string;
};

/**
 * A text button. A disabled button stays visible but dimmed, which is how the
 * app shows an action that is not available yet.
 */
export function Button({ children, variant = "secondary", size = "md", lead: Lead, keyHint, ...rest }: ButtonProps) {
	return (
		<BaseButton {...rest} {...stylex.props(text.label, styles.button, styles[size], styles[variant])}>
			{Lead === undefined ? null : <Lead size={16} aria-hidden="true" {...stylex.props(styles.icon)} />}
			{children}
			{keyHint === undefined ? null : <Kbd surface={KEY_SURFACE[variant]}>{keyHint}</Kbd>}
		</BaseButton>
	);
}
