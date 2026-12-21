/**
 * The collection as React hooks.
 *
 * Reads are cached queries. Every change goes through `useExecute` or
 * `useUndo`, which refresh all reads afterwards, so a screen never shows
 * counts from before an edit.
 */
import type { CommandInput } from "@anche/core";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { collection } from "./collection.ts";

const COLLECTION = "collection";

export function useDecks() {
	return useQuery({ queryKey: [COLLECTION, "decks"], queryFn: () => collection.decks({}) });
}

/** The data is null when the deck does not exist. */
export function useDeckOverview(deckId: string) {
	return useQuery({
		queryKey: [COLLECTION, "deckOverview", deckId],
		queryFn: () => collection.deckOverview({ deckId }),
	});
}

export function useNotes(deckId: string) {
	return useQuery({ queryKey: [COLLECTION, "notes", deckId], queryFn: () => collection.notes({ deckId }) });
}

/**
 * Reviewed cards due on each of the next `days` study days, today first.
 * Without a deck, counts every deck. While another range loads, the data is
 * still the earlier range, so its length says which range it covers.
 */
export function useForecast({ deckId = null, days }: { deckId?: string | null; days: number }) {
	return useQuery({
		queryKey: [COLLECTION, "forecast", deckId, days],
		queryFn: () => collection.forecast({ deckId, days }),
		placeholderData: keepPreviousData,
	});
}

/** Sends one command. The result says whether it was applied or why it was rejected. */
export function useExecute() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (command: Exclude<CommandInput, { kind: "importAnki" }>) => collection.execute(command),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: [COLLECTION] }),
	});
}

/** Reverts the most recent command. */
export function useUndo() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () => collection.undo({}),
		onSuccess: (result) => {
			if (result.kind === "undone" && result.summary.startsWith("Review card as "))
				window.dispatchEvent(new Event("anche:review-undone"));
			return queryClient.invalidateQueries({ queryKey: [COLLECTION] });
		},
	});
}
