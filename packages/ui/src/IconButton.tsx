import { Button as BaseButton } from "@base-ui/react/button";
import { Tooltip } from "@base-ui/react/tooltip";
import * as stylex from "@stylexjs/stylex";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { text } from "./text.ts";
import { tokens } from "./tokens.stylex.ts";

const styles = stylex.create({
	button: {
		display: "inline-flex",
		alignItems: "center",
		justifyContent: "center",
		flexShrink: 0,
		padding: 0,
		borderStyle: "none",
		borderRadius: 10,
		backgroundColor: { default: "transparent", ":hover:not(:disabled)": tokens.bgMuted },
		color: { default: tokens.text2, ":disabled": tokens.textDisabled },
		cursor: { default: "pointer", ":disabled": "default" },
		outline: "none",
		boxShadow: { default: null, ":focus-visible": tokens.shadowFocus },
		transitionProperty: "background-color",
		transitionDuration: tokens.durFast,
	},
	md: { width: 36, height: 36 },
	sm: { width: 32, height: 32 },
	tooltip: {
		display: "inline-flex",
		alignItems: "center",
		height: 32,
		padding: "0 10px",
		borderRadius: 9,
		backgroundColor: tokens.bgInverse,
		color: tokens.textInverse,
		boxShadow: tokens.shadowMd,
	},
});

const GLYPH_SIZE = { md: 18, sm: 16 } as const;

export type IconButtonProps = Omit<ComponentProps<typeof BaseButton>, "className" | "style" | "children" | "aria-label"> & {
	icon: LucideIcon;
	/** Names the action. Read by screen readers and shown as a tooltip. */
	label: string;
	size?: "md" | "sm";
};

/** A button that shows only an icon. Its label appears as a tooltip on hover and focus. */
export function IconButton({ icon: Icon, label, size = "md", ...rest }: IconButtonProps) {
	return (
		<Tooltip.Root>
			<Tooltip.Trigger
				render={<BaseButton {...rest} aria-label={label} {...stylex.props(styles.button, styles[size])} />}
			>
				<Icon size={GLYPH_SIZE[size]} aria-hidden="true" />
			</Tooltip.Trigger>
			<Tooltip.Portal>
				<Tooltip.Positioner sideOffset={6}>
					<Tooltip.Popup {...stylex.props(text.captionStrong, styles.tooltip)}>{label}</Tooltip.Popup>
				</Tooltip.Positioner>
			</Tooltip.Portal>
		</Tooltip.Root>
	);
}
