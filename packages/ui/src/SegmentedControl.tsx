import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import * as stylex from "@stylexjs/stylex";
import { text } from "./text.ts";
import { tokens } from "./tokens.stylex.ts";

const styles = stylex.create({
	group: {
		display: "inline-flex",
		flexShrink: 0,
		gap: 2,
		padding: 3,
		borderRadius: tokens.rLg,
		backgroundColor: tokens.bgMuted,
	},
	segment: {
		display: "inline-flex",
		alignItems: "center",
		justifyContent: "center",
		height: 32,
		padding: "0 14px",
		borderStyle: "none",
		borderRadius: 9,
		backgroundColor: "transparent",
		color: tokens.text2,
		cursor: "pointer",
		outline: "none",
		boxShadow: { default: null, ":focus-visible": tokens.shadowFocus },
		whiteSpace: "nowrap",
	},
	on: { backgroundColor: tokens.bgRaised, color: tokens.text1, boxShadow: tokens.shadowRaised },
});

export type SegmentedControlProps<Value extends string> = {
	/** Names the choice for screen readers. */
	label: string;
	value: Value;
	onValueChange: (value: Value) => void;
	options: { value: Value; label: string }[];
};

/** A choice between a few options that are all visible. Exactly one is always selected. */
export function SegmentedControl<Value extends string>({ label, value, onValueChange, options }: SegmentedControlProps<Value>) {
	return (
		<ToggleGroup
			aria-label={label}
			value={[value]}
			onValueChange={(pressed: unknown[]) => {
				// Pressing the selected segment again would clear the group; one option must stay selected.
				const next = options.find((option) => option.value === pressed[0]);
				if (next !== undefined) onValueChange(next.value);
			}}
			{...stylex.props(styles.group)}
		>
			{options.map((option) => (
				<Toggle
					key={option.value}
					value={option.value}
					{...stylex.props(text.label, styles.segment, option.value === value && styles.on)}
				>
					{option.label}
				</Toggle>
			))}
		</ToggleGroup>
	);
}
