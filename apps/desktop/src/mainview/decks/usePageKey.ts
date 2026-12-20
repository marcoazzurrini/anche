import { useEffect, useEffectEvent } from "react";

/**
 * Runs `action` when the user presses `key` while no control has the focus
 * and no dialog is open. This is how a page wires the key that is printed on
 * its main button, without stealing the key from fields, buttons and menus.
 */
export function usePageKey(key: string, action: () => void): void {
	const onKey = useEffectEvent((event: KeyboardEvent) => {
		if (event.key.toLowerCase() !== key.toLowerCase() || event.metaKey || event.ctrlKey || event.altKey) return;
		if (event.target !== document.body || document.querySelector('[role="dialog"]') !== null) return;
		event.preventDefault();
		action();
	});

	useEffect(() => {
		const listener = (event: KeyboardEvent) => onKey(event);
		document.addEventListener("keydown", listener);
		return () => document.removeEventListener("keydown", listener);
	}, []);
}
