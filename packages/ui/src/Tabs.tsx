import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { text } from "./text.ts";
import { tokens } from "./tokens.stylex.ts";

const styles = stylex.create({
	root: { display: "flex", flexDirection: "column", minHeight: 0, flexGrow: 1 },
	list: {
		display: "flex",
		gap: 28,
		borderBottomWidth: 1,
		borderBottomStyle: "solid",
		borderBottomColor: tokens.line,
	},
	tab: {
		display: "inline-flex",
		alignItems: "center",
		boxSizing: "border-box",
		gap: 8,
		height: 44,
		marginBottom: -1,
		padding: "0 2px",
		borderStyle: "none",
		borderBottomWidth: 2,
		borderBottomStyle: "solid",
		borderBottomColor: "transparent",
		backgroundColor: "transparent",
		color: { default: tokens.text2, ":disabled": tokens.textDisabled },
		cursor: { default: "pointer", ":disabled": "default" },
		outline: "none",
		boxShadow: { default: null, ":focus-visible": tokens.shadowFocus },
		whiteSpace: "nowrap",
	},
	active: { borderBottomColor: tokens.text1, color: tokens.text1 },
	count: { color: tokens.text3 },
	panel: { display: "flex", flexDirection: "column", flexGrow: 1, minHeight: 0, outline: "none" },
});

export type TabItem<Value extends string> = {
	value: Value;
	label: string;
	/** A figure after the label, already formatted. */
	count?: string;
	/** A disabled tab is shown but cannot be opened. */
	disabled?: boolean;
};

export type TabsProps<Value extends string> = {
	value: Value;
	onValueChange: (value: Value) => void;
	items: TabItem<Value>[];
	/** `TabPanel` elements, one per tab that can be opened. */
	children: ReactNode;
	/** Styles for the row of tabs, for example its side padding. */
	listStyle?: stylex.StyleXStyles;
};

/** A row of underlined tabs above the panel of the selected one. Arrow keys move between tabs. */
export function Tabs<Value extends string>({ value, onValueChange, items, children, listStyle }: TabsProps<Value>) {
	const known = new Map(items.map((item) => [item.value as string, item.value]));
	return (
		<BaseTabs.Root
			value={value}
			onValueChange={(next: unknown) => {
				const selected = typeof next === "string" ? known.get(next) : undefined;
				if (selected !== undefined) onValueChange(selected);
			}}
			{...stylex.props(styles.root)}
		>
			<BaseTabs.List {...stylex.props(styles.list, listStyle)}>
				{items.map((item) => (
					<BaseTabs.Tab
						key={item.value}
						value={item.value}
						disabled={item.disabled}
						{...stylex.props(item.value === value ? text.labelStrong : text.label, styles.tab, item.value === value && styles.active)}
					>
						{item.label}
						{item.count === undefined ? null : <span {...stylex.props(text.captionStrong, styles.count)}>{item.count}</span>}
					</BaseTabs.Tab>
				))}
			</BaseTabs.List>
			{children}
		</BaseTabs.Root>
	);
}

/** The content of one tab. Rendered only while its tab is selected. */
export function TabPanel({ value, children }: { value: string; children: ReactNode }) {
	return (
		<BaseTabs.Panel value={value} {...stylex.props(styles.panel)}>
			{children}
		</BaseTabs.Panel>
	);
}
