import { expect, test } from "bun:test";
import { launchApp } from "./app.ts";

test("chat tracks the visible face, clears card context on exit and resumes after restart", async () => {
	let app = await launchApp({
		seed: { decks: [{ name: "Cities", notes: [{ front: "Capital of France?", back: "Paris" }] }] },
	});
	try {
		const button = (name: string) => app.page.getByRole("button", { name, exact: true });
		const send = async (prompt: string) => {
			await app.page.getByLabel("Message to the agent").fill(prompt);
			await button("Send").click();
			await app.page.getByText("Thinking…").waitFor({ state: "hidden" });
			await app.page
				.getByText(/Claude ·/)
				.first()
				.waitFor({ timeout: 4000 });
		};
		await app.page.getByRole("button", { name: /^Study Cities/ }).click();
		await button("Toggle agent panel").click();
		await send("Current question");
		const log = app.page.getByRole("log");
		expect(await log.innerText()).toContain("Capital of France?");
		expect(await log.innerText()).not.toContain("Paris");
		await button("I don't know").click();
		await send("Explain");
		await app.page.getByText(/Claude · .*Paris/).waitFor({ timeout: 4000 });
		expect(await button("New chat").count()).toBe(0);
		await app.page.getByRole("heading", { name: "Capital of France?" }).click();
		await app.page.keyboard.press("Escape");
		await app.page.getByText("Collection", { exact: true }).first().waitFor({ timeout: 4000 });
		await send("Where am I");
		await app.page.getByText(/Claude · null/).waitFor();
		expect(await log.innerText()).toContain("Paris");
		app = await app.restartForUpdate();
		await button("Toggle agent panel").click();
		await app.page
			.getByText(/Where am I/)
			.filter({ visible: true })
			.first()
			.waitFor({ timeout: 4000 });
		expect(await app.page.getByLabel("Chat history").count()).toBe(0);
		await app.page.getByText(/Claude · .*Paris/).waitFor({ timeout: 4000 });
	} finally {
		await app.close();
	}
}, 150000);
