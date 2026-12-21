import type { ReviewSnapshot } from "../shared/rpc.ts";

// The pending update may ask for a checkpoint. Only snapshot stable screens.
let review: ReviewSnapshot | null = null;
export function trackReview(value: ReviewSnapshot | null) {
	review = value;
	return () => {
		review = null;
	};
}
export function checkpoint() {
	if (document.querySelector('[role="dialog"],[role="menu"],[data-agent-work]')) return null;
	const path = location.hash.slice(1) || "/";
	if (path === "/" || path.startsWith("/decks/") || path === "/stats") return { path, review: null };
	if (review && path === "/review/" + review.deckId) return { path, review };
	return null;
}

let initial: ReviewSnapshot | null = null;
export function restore(value: ReviewSnapshot | null) {
	initial = value;
}
export function takeResume(deckId: string) {
	return initial?.deckId === deckId ? initial : null;
}
