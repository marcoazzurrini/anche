import { expect, test } from "bun:test";
import { launchApp } from "./app.ts";
import { saveEvidence, useDesignSize } from "./evidence.ts";

test("review renders fenced examples as highlighted, selectable code", async () => {
	const source = "function label(id: number) {\n  return '<item>' + id // keep indentation\n}";
	const front = "How do you annotate a function parameter?";
	const back = "Put its type after a colon.\n\n```\n" + source + "\n```";
	const app = await launchApp({ seed: { decks: [{ name: "TypeScript", notes: [{ front, back }] }] } });
	try {
		const { page } = app;
		await useDesignSize(page);
		await page.getByRole("button", { name: /^Study TypeScript/ }).click();
		await page.getByRole("button", { name: "I don't know" }).click();
		const code = page.locator("code");
		await code.waitFor();
		expect(await code.textContent()).toBe(source);
		expect(await code.locator("item").count()).toBe(0);
		expect(await code.evaluate((el) => el.previousSibling?.textContent?.endsWith("\n"))).toBe(false);
		expect(await code.evaluate((el) => getComputedStyle(el.querySelector("span") ?? el).color !== getComputedStyle(el).color)).toBe(true);
		await saveEvidence(page, "review-code");
	} finally {
		await app.close();
	}
});
