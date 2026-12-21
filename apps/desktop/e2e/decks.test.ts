import { archive } from "../../../packages/core/src/anki.fixture.ts";
import { afterAll, beforeAll, expect, test } from "bun:test";
import { type RunningApp, launchApp } from "./app.ts";
import { saveEvidence, useDesignSize } from "./evidence.ts";

const LAUNCH_TIMEOUT_MS = 150_000;

let app: RunningApp;

beforeAll(async () => {
	app = await launchApp({ archive: archive(true) });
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
	expect(await page.getByRole("button", { name: "Import file" }).isDisabled()).toBe(false);
	expect(await page.getByRole("button", { name: "Get decks" }).isEnabled()).toBe(true);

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
	expect(await page.getByRole("region", { name: "Recently added" }).textContent()).toContain(
		"This deck has no cards yet.",
	);
	expect(await page.getByRole("region", { name: "Hardest cards" }).textContent()).toContain("No card has lapsed.");
	expect(await page.getByRole("button", { name: "Study 0 cards" }).isDisabled()).toBe(true);
	await page.getByRole("tab", { name: "Options" }).click();
	await page.getByLabel(/Desired retention/).waitFor();
	await page.getByRole("link", { name: "Decks" }).click();
	await openDeck("Spanish");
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

test("the navigation reaches every area, and the agent panel opens with an empty composer", async () => {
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
	expect(await agentPanel.getByLabel("Message to the agent").isDisabled()).toBe(false);
	expect(await agentPanel.getByRole("button", { name: "Send" }).isDisabled()).toBe(true);
	await saveEvidence(page, "shell-agent-panel");

	await agentPanel.getByRole("button", { name: "Close agent panel" }).click();
	await agentPanel.waitFor({ state: "detached" });
});

test("write a card, recall it, grade by keyboard and verify the review survives reload", async () => {
	const { page } = app;
	await page.getByRole("link", { name: "Add" }).click();
	await page.getByLabel("Front").fill("What is the capital of Peru?");
	await page.getByLabel("Back").fill("Lima");
	await saveEvidence(page, "add");
	await page.keyboard.press("Meta+Enter");
	await page.getByText("1 added this session").waitFor();
	await page.getByRole("link", { name: "Decks" }).click();
	await page.getByRole("button", { name: "Study Spanish" }).click();
	await page.getByText("What is the capital of Peru?").waitFor();
	expect(await page.getByText("Lima").count()).toBe(0);
	await saveEvidence(page, "question");
	await page.keyboard.press("Space");
	await page.getByText("Lima").waitFor();
	await saveEvidence(page, "answer");
	await page.keyboard.press("4");
	await page.getByText("Session complete").waitFor();
	await page.getByRole("button", { name: "Back to decks" }).click();
	await page.getByRole("link", { name: "Stats" }).click();
	await page.reload();
	await page.getByText("100%", { exact: true }).waitFor();
	await saveEvidence(page, "stats");
}, 20000);

test("preview, import, edit and undo a bulk deletion", async () => {
	const { page } = app;
	await page.getByRole("link", { name: "Decks" }).click();
	await page.getByRole("button", { name: "Import file" }).click();
	await page.getByLabel("Or paste text").fill("Uno,One\nDos,Two");
	await saveEvidence(page, "import");
	await page.getByRole("button", { name: "Import 2 cards" }).click();
	await page.getByText(/Add 2 notes/).waitFor();
	await page.getByRole("link", { name: "Browse" }).click();
	await page.getByLabel("Search cards").fill("Uno");
	await page.getByRole("button", { name: "Edit", exact: true }).click();
	await page.getByLabel("Back").fill("One in English");
	await page.getByRole("button", { name: "Save changes" }).click();
	await page.getByText("One in English").waitFor();
	await page.getByLabel("Search cards").fill("");
	await page.getByLabel("Select Uno").check();
	await page.getByLabel("Select Dos").check();
	await saveEvidence(page, "browse");
	await page.getByRole("button", { name: "Delete 2 notes" }).click();
	await page.getByRole("button", { name: "Confirm deletion of 2 notes" }).click();
	await page.getByText("1 note", { exact: true }).waitFor();
	await page.keyboard.press("Meta+z");
	await page.getByText("3 notes", { exact: true }).waitFor();
	await page.getByRole("link", { name: "Settings" }).click();
	await page.getByLabel(/Desired retention/).selectOption("94");
	await page.getByText("Anche 0.0.1", { exact: true }).waitFor();
	await saveEvidence(page, "settings");
	await page.reload();
	await page.getByRole("link", { name: "Settings" }).click();
	await page.getByRole("combobox", { name: /Desired retention/ }).waitFor();
	await page.getByRole("combobox", { name: /Desired retention/ }).and(page.locator(":enabled")).waitFor();
	expect(await page.getByLabel(/Desired retention/).inputValue()).toBe("94");
}, 20000);

test("random editing and focus changes never reveal an answer before the user asks", async () => {
	const { page } = app;
	await page.getByRole("link", { name: "Decks" }).click();
	await page.getByRole("button", { name: "Study Spanish" }).click();
	await page
		.getByText("Uno", { exact: true })
		.or(page.getByText("Dos", { exact: true }))
		.waitFor();
	const fc = await import("fast-check");
	await fc.assert(
		fc.asyncProperty(
			fc.array(fc.constantFrom("1", "4", "Space", "Backspace", "ArrowLeft", "x"), { minLength: 1, maxLength: 6 }),
			async (keys) => {
				const input = page.getByLabel("Your answer");
				await input.fill("");
				for (const key of keys) await input.press(key);
				expect(await page.getByText("Answer", { exact: true }).count()).toBe(0);
				expect(await page.getByRole("button", { name: /^Good/ }).count()).toBe(0);
			},
		),
		{ numRuns: 12 },
	);
	await page.getByRole("button", { name: "End session" }).click();
}, 15000);

test("an archive is previewed before import, confirmed once and undone as a whole", async () => {
	const { page } = app;
	const home = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Decks" });
	const choose = async () => {
		await home.click();
		await page.getByRole("button", { name: "Import file" }).click();
		await page.getByRole("button", { name: "Choose Anki package" }).click();
		await page.getByText("Rome", { exact: true }).waitFor();
	};
	await choose();
	await saveEvidence(page, "anki-preview");
	await page.getByRole("button", { name: "Cancel" }).click();
	await home.click();
	await deckRow("Spanish").waitFor();
	expect(await deckRow("Geography").count()).toBe(0);
	await choose();
	await page.getByRole("button", { name: /^Import 1 Anki card/ }).click();
	await page.getByText(/Imported ·/).waitFor();
	await home.click();
	await deckRow("Geography").waitFor();
	await page.getByRole("button", { name: "Group decks" }).click();
	await dialog().getByLabel("Parent deck").fill("Interview Prep");
	for (const name of ["Spanish", "Geography"]) await dialog().getByRole("checkbox", { name }).check();
	await dialog().getByRole("button", { name: "Create parent" }).click();
	await deckRow("Interview Prep").waitFor();
	await openDeck("Interview Prep");
	await home.click();
	await page.keyboard.press("Meta+z");
	await deckRow("Interview Prep").waitFor({ state: "detached" });
	await deckRow("Geography").waitFor();
	await page.keyboard.press("Meta+z");
	await deckRow("Geography").waitFor({ state: "detached" });
	await deckRow("Spanish").waitFor();
}, 15000);
