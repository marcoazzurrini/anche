import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import type { Anche } from "@anche/core";
import { z } from "zod";

function result(data: unknown) {
	return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
}

export function studyTools(app: Anche) {
	const deckSchema = z.string().describe("Exact deck ID from decks").optional();
	return createSdkMcpServer({
		name: "study",
		tools: [
			tool("decks", "List decks with IDs, hierarchy and due counts", {}, async () => result(app.decks())),
			tool(
				"search",
				"Find related cards by literal text or tag, up to 8 matches",
				{
					deckId: deckSchema,
					text: z.string().trim().min(1),
				},
				async ({ deckId, text }) => {
					const matches = [];
					for (const deck of app.decks()) {
						if (deckId && deck.id !== deckId) continue;
						for (const note of app.notes(deck.id)) {
							for (const card of note.cards) {
								if (
									![card.question, card.answer, note.tags ?? ""].some((s) =>
										s.toLowerCase().includes(text.toLowerCase()),
									)
								)
									continue;
								matches.push({
									deck: deck.name,
									question: card.question.slice(0, 600),
									answer: card.answer.slice(0, 1200),
								});
								if (matches.length === 8) return result(matches);
							}
						}
					}
					return result(matches);
				},
			),
			tool(
				"progress",
				"Study statistics and most missed cards for the past 30 days",
				{ deckId: deckSchema },
				async ({ deckId }) => {
					const deck = app.decks().find((d) => d.id === deckId);
					if (deckId && !deck) return result("Unknown deck");
					const { ratings, retention, streak, weakest, ms, difficulty, recall } = app.statistics(deck?.id, 30);
					return result({ ratings, retention, streak, weakest, ms, difficulty, recall });
				},
			),
			tool("forecast", "Upcoming reviews for the next seven days", { deckId: deckSchema }, async ({ deckId }) => {
				const deck = app.decks().find((d) => d.id === deckId);
				if (deckId && !deck) return result("Unknown deck");
				return result(app.forecast({ ...(deck && { deckId: deck.id }), days: 7 }));
			}),
		],
	});
}
