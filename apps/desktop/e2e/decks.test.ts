import { afterAll, beforeAll, expect, test } from "bun:test";
import { type RunningApp, launchApp } from "./app.ts";
import { saveEvidence, useDesignSize } from "./evidence.ts";

const LAUNCH_TIMEOUT_MS = 150_000;

let app: RunningApp;

beforeAll(async () => {
	app = await launchApp();
	await useDesignSize(app.page);
}, LAUNCH_TIMEOUT_MS);

afterAll(async () => {
	await app.close();
});

const deckRow = (name: string) => app.page.getByRole("button", { name: new RegExp(`^${name}: `) });
const dialog = () => app.page.getByRole("dialog");

async function openDeck(name: string): Promise<void> {
	await deckRow(name).click();
	await app.page.getByRole("button", { name: `Open ${name}` }).click();
	await app.page.getByRole("heading", { level: 1, name }).waitFor();
}

test("a new collection opens on the first-run screen, set in the bundled fonts", async () => {
	const { page } = app;
	await page.getByRole("heading", { name: "No decks yet" }).waitFor();

	expect(await page.title()).toBe("Anche");
	expect(await page.getByRole("link", { name: "Decks" }).getAttribute("aria-current")).toBe("page");
	// Import and shared decks are later work, so their buttons are present but disabled.
	expect(await page.getByRole("button", { name: "Import file" }).isDisabled()).toBe(true);
	expect(await page.getByRole("button", { name: "Get decks" }).isDisabled()).toBe(true);

	await page.evaluate(() => document.fonts.ready);
	const loadedFonts = await page.evaluate(() => ({
		inter: document.fonts.check('16px "Inter"'),
		manrope: document.fonts.check('600 40px "Manrope"'),
		mono: document.fonts.check('11px "JetBrains Mono"'),
	}));
	expect(loadedFonts).toEqual({ inter: true, manrope: true, mono: true });
	const headingFont = await page
		.getByRole("heading", { name: "No decks yet" })
		.evaluate((heading) => getComputedStyle(heading).fontFamily);
	expect(headingFont).toBe("Manrope");

	await saveEvidence(page, "decks-first-run");
});

test("a blank deck name is refused next to the field, and a real name creates the deck", async () => {
	const { page } = app;
	// The key printed on the main button opens the dialog.
	await page.keyboard.press("Enter");
	await dialog().getByRole("heading", { name: "Create deck" }).waitFor();

	await page.keyboard.press("Enter");
	await dialog().getByText("Enter a name for the deck.").waitFor();
	// The page behind an open dialog is hidden from assistive technology, but it must not have changed.
	expect(await page.getByRole("heading", { name: "No decks yet", includeHidden: true }).count()).toBe(1);

	await dialog().getByLabel("Deck name").fill("  Spanish ");
	await saveEvidence(page, "decks-create-dialog");
	await page.keyboard.press("Enter");
	await dialog().waitFor({ state: "detached" });

	// A deck without cards has nothing due, so the day counts as done.
	await page.getByRole("heading", { name: "You are done for today" }).waitFor();
	await page.getByText("No reviews are due tomorrow.").waitFor();
	expect(await deckRow("Spanish").getAttribute("aria-label")).toBe("Spanish: 0 new, 0 learning, 0 due");
	expect(await deckRow("Spanish").getAttribute("aria-pressed")).toBe("true");
	expect(await page.getByRole("button", { name: "Study ahead" }).isDisabled()).toBe(true);

	// A reload reads the list again from the main process, which proves the deck was stored there.
	await page.reload();
	await deckRow("Spanish").waitFor();
	await saveEvidence(page, "decks-all-done");
});

test("the dialog closes without creating anything when the user cancels", async () => {
	const { page } = app;
	await page.getByRole("button", { name: "Create deck" }).click();
	await dialog().getByLabel("Deck name").fill("Never created");
	await page.keyboard.press("Escape");
	await dialog().waitFor({ state: "detached" });

	expect(await deckRow("Never created").count()).toBe(0);
	expect(await page.getByRole("button", { name: /^.+: \d+ new/ }).count()).toBe(1);
});

test("the page of an empty deck shows zeroes and no invented figures", async () => {
	const { page } = app;
	await openDeck("Spanish");

	expect(await page.getByRole("link", { name: "Decks" }).first().getAttribute("aria-current")).toBe("page");
	await page.getByText("0 new", { exact: true }).waitFor();
	expect(await page.getByRole("region", { name: "Recently added" }).textContent()).toContain("This deck has no cards yet.");
	expect(await page.getByRole("region", { name: "Hardest cards" }).textContent()).toContain("No card has lapsed.");
	expect(await page.getByRole("button", { name: "Study 0 cards" }).isDisabled()).toBe(true);
	expect(await page.getByRole("tab", { name: "Options" }).isDisabled()).toBe(true);
});

test("a deck is renamed from its page", async () => {
	const { page } = app;
	await page.getByRole("button", { name: "Deck actions" }).click();
	await page.getByRole("menuitem", { name: "Rename deck" }).click();
	const nameField = dialog().getByLabel("Deck name");
	expect(await nameField.inputValue()).toBe("Spanish");

	await nameField.fill("Español");
	await dialog().getByRole("button", { name: "Rename deck" }).click();
	await dialog().waitFor({ state: "detached" });

	await page.getByRole("heading", { level: 1, name: "Español" }).waitFor();
	await page.getByRole("main").getByRole("link", { name: "Decks" }).click();
	await deckRow("Español").waitFor();
	expect(await deckRow("Spanish").count()).toBe(0);
});

test("a deleted deck comes back with Undo, and ⌘Z undoes the change before it", async () => {
	const { page } = app;
	await openDeck("Español");
	await page.getByRole("button", { name: "Deck actions" }).click();
	await page.getByRole("menuitem", { name: "Delete deck" }).click();

	// Deleting needs no confirmation because the toast offers Undo.
	await page.getByRole("heading", { name: "No decks yet" }).waitFor();
	await page.getByText("Deck Español deleted").waitFor();
	await saveEvidence(page, "decks-deleted-toast");

	await page.getByRole("button", { name: "Undo" }).click();
	await deckRow("Español").waitFor();
	expect(await page.getByRole("heading", { name: "No decks yet" }).count()).toBe(0);

	await page.locator("body").press("Meta+z");
	await page.getByText("Undone: Rename deck Spanish to Español").waitFor();
	await deckRow("Spanish").waitFor();
	expect(await deckRow("Español").count()).toBe(0);
});

test("the navigation reaches every area, and the agent panel opens as an inert frame", async () => {
	const { page } = app;
	for (const area of ["Add", "Browse", "Stats", "Settings"]) {
		await page.getByRole("link", { name: area }).click();
		await page.getByRole("heading", { level: 1, name: area }).waitFor();
		expect(await page.getByRole("link", { name: area }).getAttribute("aria-current")).toBe("page");
		expect(await page.getByRole("link", { name: "Decks" }).getAttribute("aria-current")).toBeNull();
	}
	await page.getByRole("link", { name: "Decks" }).click();
	await deckRow("Spanish").waitFor();

	const agentPanel = page.getByRole("complementary", { name: "Agent" });
	expect(await agentPanel.count()).toBe(0);
	await page.getByRole("button", { name: "Toggle agent panel" }).click();
	await agentPanel.waitFor();
	expect(await agentPanel.getByLabel("Message to the agent").isDisabled()).toBe(true);
	expect(await agentPanel.getByRole("button", { name: "Send" }).isDisabled()).toBe(true);
	await saveEvidence(page, "shell-agent-panel");

	await agentPanel.getByRole("button", { name: "Close agent panel" }).click();
	await agentPanel.waitFor({ state: "detached" });
});
