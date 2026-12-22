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
		await button(/^Flag note/).click();
		await button(/^Remove flag/).click();
		await button(/^Flag note/).waitFor();
		await button(/^Edit note/).click();
		await page.getByRole("dialog").waitFor();
		await page.keyboard.press("Escape");
		await page.getByRole("dialog").waitFor({ state: "detached" });
		await button(/^More actions/).click();
		await page.getByRole("menuitem", { name: "Suspend card" }).waitFor();
		await page.keyboard.press("Escape");
		await page.getByRole("menu").waitFor({ state: "detached" });
		await answer.fill("Well");
		await page.keyboard.press("Meta+d");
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

test("updating during review restores the draft and the revealed card without rating it", async () => {
	let app = await launchApp({
		seed: { decks: [{ name: "Cities", notes: [{ front: "Capital of France?", back: "Paris" }] }] },
	});
	try {
		await app.page.getByRole("button", { name: "Study Cities" }).click();
		await app.page.getByLabel("Your answer").fill("Paris, France");
		app = await app.restartForUpdate();
		expect(await app.page.getByLabel("Your answer").inputValue()).toBe("Paris, France");
		await app.page.getByRole("button", { name: "I don't know" }).click();
		await app.page.getByText("Paris", { exact: true }).waitFor();
		app = await app.restartForUpdate();
		const reference = app.page.getByText("Paris", { exact: true });
		expect(await reference.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(22);
		await app.page.getByText("1 of 1").waitFor();
		await app.page.getByText("Your answer · Paris, France").waitFor();
		for (const name of [/^Hard/, /^Good/, /^Easy/]) {
			expect(await app.page.getByRole("button", { name }).isDisabled()).toBe(true);
		}
		await app.page.keyboard.press("4");
		await app.page.keyboard.press("Enter");
		await app.page.getByText("Session complete").waitFor();
		await app.page.getByText(/^AGAIN\s*1$/).waitFor();
	} finally {
		await app.close();
	}
}, 150000);
