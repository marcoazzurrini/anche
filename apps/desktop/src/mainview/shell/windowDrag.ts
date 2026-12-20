/**
 * Electrobun lets the user move the window by dragging any element with the
 * drag class. Interactive elements inside such a region need the no-drag
 * class, or a click on them would start a drag instead.
 */
export const DRAG_REGION = "electrobun-webkit-app-region-drag";
export const NO_DRAG = "electrobun-webkit-app-region-no-drag";

/** Adds a window-drag class to the props that `stylex.props` returns. */
export function withClass<Props extends { className?: string }>(props: Props, extraClass: string): Props {
	return { ...props, className: props.className === undefined ? extraClass : `${props.className} ${extraClass}` };
}
