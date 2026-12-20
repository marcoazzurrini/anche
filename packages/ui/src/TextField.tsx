import { Field } from "@base-ui/react/field";
import { Input } from "@base-ui/react/input";
import * as stylex from "@stylexjs/stylex";
import { text } from "./text.ts";
import { tokens } from "./tokens.stylex.ts";

const styles = stylex.create({
	field: { display: "flex", flexDirection: "column", gap: 6 },
	label: { color: tokens.text1 },
	input: {
		boxSizing: "border-box",
		height: 40,
		padding: "0 12px",
		borderRadius: tokens.rLg,
		backgroundColor: tokens.bgSurface,
		color: tokens.text1,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: { default: tokens.lineControl, ":focus": tokens.accent },
		boxShadow: { default: null, ":focus": tokens.shadowFocus },
		outline: "none",
		"::placeholder": { color: tokens.text3 },
	},
	invalid: { borderColor: tokens.danger },
	error: { color: tokens.danger },
});

export type TextFieldProps = {
	label: string;
	value: string;
	onValueChange: (value: string) => void;
	placeholder?: string;
	/** Says how to fix the value. When set, the field is marked invalid and the message is shown under it. */
	error?: string;
	/** Focuses the field and selects its text when it appears. Use it for the one field of a dialog. */
	autoFocus?: boolean;
};

/** A single-line text input with a visible label. */
export function TextField({ label, value, onValueChange, placeholder, error, autoFocus = false }: TextFieldProps) {
	return (
		<Field.Root invalid={error !== undefined} {...stylex.props(styles.field)}>
			<Field.Label {...stylex.props(text.label, styles.label)}>{label}</Field.Label>
			<Input
				value={value}
				onValueChange={onValueChange}
				placeholder={placeholder}
				autoFocus={autoFocus}
				onFocus={autoFocus ? (event) => event.currentTarget.select() : undefined}
				{...stylex.props(text.small, styles.input, error !== undefined && styles.invalid)}
			/>
			{error === undefined ? null : (
				<Field.Error match {...stylex.props(text.caption, styles.error)}>
					{error}
				</Field.Error>
			)}
		</Field.Root>
	);
}
