import { expect, test } from "bun:test";
import { classify, suggest } from "./grading.ts";

const correct = { accuracy: "correct", essentials: "complete", contradiction: "no", recall: "direct" } as const;
test("one recall grade, with failure taking precedence over effort and ambiguity left manual", () => {
	for (const accuracy of ["correct", "partial", "wrong"] as const)
		for (const essentials of ["complete", "missing"] as const)
			for (const contradiction of ["yes", "no"] as const)
				for (const recall of ["direct", "effortful", "unclear"] as const) {
					const decision = suggest({ accuracy, essentials, contradiction, recall }, "test");
					const failed = accuracy !== "correct" || essentials === "missing" || contradiction === "yes";
					expect(decision.rating).toBe(
						recall === "unclear" ? null : failed ? "again" : recall === "effortful" ? "hard" : "good",
					);
				}
});

const example = { question: "Why?", reference: "The reason", answer: "My words" };
test("structured providers are validated before making a suggestion", async () => {
	const keys = ["OPENROUTER_API_KEY"];
	const previous = keys.map((key) => process.env[key]);
	try {
		for (const key of keys) process.env[key] = "test";
		for (const model of ["typesafe/jev-1.16", "cloudflare/clef", "cloudflare/clef-flash", "cloudflare/clef-2"]) {
			const answers = Object.fromEntries(Object.entries(correct).map(([k, choice]) => [k, { choice }]));
			const send = Object.assign(
				async (url: Parameters<typeof fetch>[0], init?: RequestInit) => {
					const body = JSON.parse(String(init?.body));
					expect(body.model).toBe(model);
					expect(String(url)).toBe("https://openrouter.ai/api/v1/decisions");
					expect(body.messages).toBeUndefined();
					expect(body.state).toEqual(example);
					expect(Object.keys(body.questions)).toHaveLength(4);
					return Response.json({ answers });
				},
				{ preconnect: fetch.preconnect },
			);
			expect(await classify(example, model, send)).toEqual(correct);
		}
		const invalid = Object.assign(
			async () => Response.json({ choices: [{ message: { content: '{"rating":"easy"}' } }] }),
			{ preconnect: fetch.preconnect },
		);
		await expect(classify(example, "test", invalid)).rejects.toThrow();
	} finally {
		keys.forEach((key, i) => {
			const old = previous[i];
			if (old === undefined) delete process.env[key];
			else process.env[key] = old;
		});
	}
});
