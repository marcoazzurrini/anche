import { createContext, useContext, useLayoutEffect } from "react";
import type { Feedback, VisibleCard } from "../shared/rpc.ts";

export const PublishCard = createContext<(value: VisibleCard | null) => void>(() => {});
export function useVisibleCard(
	card: { id: string; question: string; answer: string } | undefined,
	deck: string,
	shown: boolean,
	draft = "",
	feedback: Feedback | null = null,
) {
	const publish = useContext(PublishCard);
	const { id, question, answer } = card ?? {};
	useLayoutEffect(() => {
		if (!id || question === undefined) return;
		publish({
			id,
			deck,
			question,
			...(shown && answer !== undefined && { answer }),
			...(shown && draft && { response: draft }),
			...(shown && feedback && { feedback }),
		});
		return () => publish(null);
	}, [publish, id, question, answer, deck, shown, draft, feedback]);
}
