import { expect, test } from "bun:test";
import { launchApp } from "./app.ts";

test("voice can be discarded, edited and graded without committing a suggested rating", async () => {
	const app = await launchApp({
		seed: { decks: [{ name: "Cities", notes: [{ front: "Capital of France?", back: "Paris" }] }] },
	});
	try {
		const { page } = app;
		const button = (name: RegExp) => page.getByRole("button", { name });
		await button(/^Study Cities/).click();
		const answer = page.getByRole("textbox", { name: "Your answer" });
		await answer.fill("Well");
		await button(/Record answer/).click();
		await button(/Discard/).click();
		expect(await answer.inputValue()).toBe("Well");
		await button(/Record answer/).click();
		await button(/Stop recording/).click();
		await page.waitForFunction(
			() => document.querySelector("textarea")?.value === "Well I think it is Paris",
			undefined,
			{ timeout: 3000 },
		);
		await answer.fill("I think it is Paris.");
		await button(/Check answer/).click();
		await page.getByText("Suggested · HARD").waitFor();
		await page.getByText("Your answer · I think it is Paris.").waitFor();
		await page.keyboard.press("4");
		await page.getByText("Session complete").waitFor();
	} finally {
		await app.close();
	}
}, 150000);
