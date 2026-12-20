import { Menu as BaseMenu } from "@base-ui/react/menu";
import * as stylex from "@stylexjs/stylex";
import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";
import { text } from "./text.ts";
import { tokens } from "./tokens.stylex.ts";

const styles = stylex.create({
	popup: {
		display: "flex",
		flexDirection: "column",
		boxSizing: "border-box",
		gap: 2,
		width: 260,
		padding: 6,
		borderRadius: 14,
		backgroundColor: tokens.bgSurface,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: tokens.line,
		boxShadow: tokens.shadowLg,
		outline: "none",
	},
	item: {
		display: "flex",
		alignItems: "center",
		gap: 10,
		height: 36,
		padding: "0 10px",
		borderRadius: tokens.rMd,
		color: tokens.text1,
		cursor: "default",
		outline: "none",
		whiteSpace: "nowrap",
	},
	highlighted: { backgroundColor: tokens.bgMuted },
	icon: { flexShrink: 0, color: tokens.text2 },
	danger: { color: tokens.danger },
	separator: { height: 1, margin: "4px 0", backgroundColor: tokens.line },
});

export type MenuEntry =
	| {
			kind: "action";
			label: string;
			icon: LucideIcon;
			/** danger marks an action that destroys data. */
			tone?: "default" | "danger";
			onSelect: () => void;
	  }
	| { kind: "separator" };

export type MenuProps = {
	/** The button that opens the menu. It must pass the props it receives on to a button element. */
	trigger: ReactElement<Record<string, unknown>>;
	entries: MenuEntry[];
};

/** A list of actions that opens under its trigger. Arrow keys move, Enter selects, Escape closes. */
export function Menu({ trigger, entries }: MenuProps) {
	return (
		<BaseMenu.Root>
			<BaseMenu.Trigger render={trigger} />
			<BaseMenu.Portal>
				<BaseMenu.Positioner align="end" sideOffset={6}>
					<BaseMenu.Popup {...stylex.props(styles.popup)}>
						{entries.map((entry, index) => {
							if (entry.kind === "separator") {
								// Separators have no identity of their own, and the entries of a menu do not reorder.
								// oxlint-disable-next-line react/no-array-index-key
								return <BaseMenu.Separator key={index} {...stylex.props(styles.separator)} />;
							}
							const danger = entry.tone === "danger";
							return (
								<BaseMenu.Item
									key={entry.label}
									onClick={entry.onSelect}
									className={({ highlighted }) =>
										stylex.props(text.label, styles.item, danger && styles.danger, highlighted && styles.highlighted)
											.className ?? ""
									}
								>
									<entry.icon size={16} aria-hidden="true" {...stylex.props(styles.icon, danger && styles.danger)} />
									{entry.label}
								</BaseMenu.Item>
							);
						})}
					</BaseMenu.Popup>
				</BaseMenu.Positioner>
			</BaseMenu.Portal>
		</BaseMenu.Root>
	);
}
