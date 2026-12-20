import { Toast as BaseToast } from "@base-ui/react/toast";
import * as stylex from "@stylexjs/stylex";
import { CircleCheck } from "lucide-react";
import { type ReactNode, useCallback } from "react";
import { Kbd } from "./Kbd.tsx";
import { text } from "./text.ts";
import { tokens } from "./tokens.stylex.ts";

const TOAST_DURATION_MS = 8000;

const styles = stylex.create({
	viewport: {
		position: "fixed",
		bottom: 88,
		left: 0,
		right: 0,
		display: "flex",
		flexDirection: "column",
		alignItems: "center",
		gap: 8,
		pointerEvents: "none",
	},
	toast: {
		display: "inline-flex",
		alignItems: "center",
		boxSizing: "border-box",
		gap: 12,
		height: 52,
		padding: "0 8px 0 16px",
		borderRadius: 14,
		backgroundColor: tokens.bgInverse,
		color: tokens.textInverse,
		boxShadow: tokens.shadowLg,
		pointerEvents: "auto",
		whiteSpace: "nowrap",
	},
	plain: { paddingRight: 16 },
	glyph: { flexShrink: 0, color: tokens.successOnInverse },
	title: { margin: 0 },
	action: {
		display: "inline-flex",
		alignItems: "center",
		gap: 8,
		height: 36,
		marginLeft: 12,
		padding: "0 8px 0 12px",
		borderStyle: "none",
		borderRadius: 10,
		backgroundColor: tokens.keyInverseBg,
		color: tokens.textInverse,
		cursor: "pointer",
		outline: "none",
		boxShadow: { default: null, ":focus-visible": tokens.shadowFocus },
	},
});

type ToastAction = {
	label: string;
	/** The key printed on the action. The caller wires the key. */
	keyHint?: string;
	onSelect: () => void;
};

/** Narrows the untyped data that Base UI carries with a toast. */
function readAction(data: unknown): ToastAction | null {
	if (typeof data !== "object" || data === null || !("action" in data)) return null;
	// Only `useToast` below adds toasts, and it always stores a ToastAction under this key.
	return data.action as ToastAction;
}

function ToastList() {
	const { toasts, close } = BaseToast.useToastManager();
	return toasts.map((toast) => {
		const action = readAction(toast.data);
		return (
			<BaseToast.Root key={toast.id} toast={toast} {...stylex.props(styles.toast, action === null && styles.plain)}>
				<CircleCheck size={18} aria-hidden="true" {...stylex.props(styles.glyph)} />
				<BaseToast.Title {...stylex.props(text.label, styles.title)} />
				{action === null ? null : (
					<BaseToast.Action
						{...stylex.props(text.label, styles.action)}
						onClick={() => {
							action.onSelect();
							close(toast.id);
						}}
					>
						{action.label}
						{action.keyHint === undefined ? null : <Kbd surface="onInverse">{action.keyHint}</Kbd>}
					</BaseToast.Action>
				)}
			</BaseToast.Root>
		);
	});
}

/** Shows the toasts of everything inside it at the bottom of the window. Wrap the app in it once. */
export function ToastProvider({ children }: { children: ReactNode }) {
	return (
		<BaseToast.Provider timeout={TOAST_DURATION_MS} limit={1}>
			{children}
			<BaseToast.Portal>
				<BaseToast.Viewport {...stylex.props(styles.viewport)}>
					<ToastList />
				</BaseToast.Viewport>
			</BaseToast.Portal>
		</BaseToast.Provider>
	);
}

export type Toasts = {
	/**
	 * Confirms something that just happened. The toast replaces any earlier
	 * one and leaves by itself after a few seconds. Returns a function that
	 * removes it sooner.
	 */
	show: (toast: { message: string; action?: ToastAction }) => () => void;
};

/** Must be called under a `ToastProvider`. */
export function useToast(): Toasts {
	const { add, close } = BaseToast.useToastManager();
	const show = useCallback<Toasts["show"]>(
		({ message, action }) => {
			const id = add({ title: message, data: action === undefined ? undefined : { action } });
			return () => close(id);
		},
		[add, close],
	);
	return { show };
}
