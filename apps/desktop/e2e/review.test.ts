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
		await answer.waitFor();
		const mic = button(/Record answer/);
		expect(await mic.innerText()).toBe("");
		expect(await page.getByText(/Whisper transcribes|0 reviewed/).count()).toBe(0);
		const box = await answer.boundingBox(),
			icon = await mic.boundingBox();
		if (!box || !icon) throw new Error("Missing answer field or microphone");
		expect(icon.x).toBeGreaterThan(box.x);
		expect(icon.y).toBeGreaterThan(box.y);
		expect(icon.x + icon.width).toBeLessThan(box.x + box.width);
		expect(icon.y + icon.height).toBeLessThan(box.y + box.height);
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
