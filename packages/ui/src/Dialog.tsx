import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { text } from "./text.ts";
import { tokens } from "./tokens.stylex.ts";

const styles = stylex.create({
	backdrop: { position: "fixed", inset: 0, backgroundColor: tokens.bgOverlay },
	popup: {
		position: "fixed",
		top: "50%",
		left: "50%",
		transform: "translate(-50%, -50%)",
		display: "flex",
		flexDirection: "column",
		boxSizing: "border-box",
		gap: 20,
		width: 560,
		maxWidth: "calc(100vw - 48px)",
		padding: 32,
		borderRadius: 28,
		backgroundColor: tokens.bgSurface,
		boxShadow: tokens.shadowLg,
		outline: "none",
	},
	heading: { display: "flex", flexDirection: "column", gap: 8 },
	title: { margin: 0, color: tokens.text1 },
	description: { margin: 0, lineHeight: "26px", color: tokens.text2 },
});

export type DialogProps = {
	open: boolean;
	/** Called when the user dismisses the dialog with Escape or a click outside it. */
	onOpenChange: (open: boolean) => void;
	title: string;
	description?: string;
	/** The body: fields, then the row of buttons. */
	children: ReactNode;
};

/**
 * A modal dialog in the middle of the window. While it is open, the rest of
 * the window cannot be reached and focus stays inside it.
 */
export function Dialog({ open, onOpenChange, title, description, children }: DialogProps) {
	return (
		<BaseDialog.Root open={open} onOpenChange={onOpenChange}>
			<BaseDialog.Portal>
				<BaseDialog.Backdrop {...stylex.props(styles.backdrop)} />
				<BaseDialog.Popup {...stylex.props(styles.popup)}>
					<div {...stylex.props(styles.heading)}>
						<BaseDialog.Title {...stylex.props(text.displayLg, styles.title)}>{title}</BaseDialog.Title>
						{description === undefined ? null : (
							<BaseDialog.Description {...stylex.props(text.body, styles.description)}>
								{description}
							</BaseDialog.Description>
						)}
					</div>
					{children}
				</BaseDialog.Popup>
			</BaseDialog.Portal>
		</BaseDialog.Root>
	);
}
