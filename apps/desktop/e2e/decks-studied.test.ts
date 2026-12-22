import { afterAll, beforeAll, expect, test } from "bun:test";
import { type RunningApp, launchApp } from "./app.ts";
import { atDefaultWindowSize, saveEvidence, useDesignSize } from "./evidence.ts";
import { STUDIED_COLLECTION } from "./seed.ts";

const LAUNCH_TIMEOUT_MS = 150_000;

let app: RunningApp;

beforeAll(async () => {
	app = await launchApp({ seed: STUDIED_COLLECTION });
	await useDesignSize(app.page);
}, LAUNCH_TIMEOUT_MS);

afterAll(async () => {
	await app.close();
});

const deckRow = (name: string) => app.page.getByRole("button", { name: new RegExp(`^${name}: `) });
const region = (name: string) => app.page.getByRole("region", { name, exact: true });

async function rowTexts(regionName: string): Promise<string[]> {
	await region(regionName).getByRole("listitem").first().waitFor();
	const rows = await region(regionName).getByRole("listitem").allTextContents();
	return rows.map((row) => row.trim());
}

test("the deck list states what is due today in every deck", async () => {
	const { page } = app;
	// Spanish holds four reviews that are due; the learning card and the new cards are counted apart.
	await page.getByRole("heading", { name: "4 reviews due today" }).waitFor();
	await page.getByText("Plus 2 new cards. Pick a deck to start.").waitFor();

	expect(await deckRow("Spanish").getAttribute("aria-label")).toBe("Spanish: 2 new, 1 learning, 4 due");
	expect(await deckRow("World capitals").getAttribute("aria-label")).toBe("World capitals: 0 new, 0 learning, 0 due");
	expect(await deckRow("Music theory").getAttribute("aria-label")).toBe("Music theory: 0 new, 0 learning, 0 due");
	// The first deck with cards due is selected, and the main button names it.
	expect(await deckRow("Spanish").getAttribute("aria-pressed")).toBe("true");
	expect(await page.getByRole("button", { name: "Study Spanish" }).isEnabled()).toBe(true);

	await saveEvidence(page, "decks-cards-due");
});

test("the arrow keys move the selection, and a deck with nothing due cannot be studied", async () => {
	const { page } = app;
	await deckRow("Spanish").focus();
	await page.keyboard.press("ArrowDown");

	expect(await deckRow("World capitals").getAttribute("aria-pressed")).toBe("true");
	expect(await deckRow("Spanish").getAttribute("aria-pressed")).toBe("false");
	expect(await page.getByRole("button", { name: "Study World capitals" }).isDisabled()).toBe(true);

	await page.keyboard.press("Enter");
	expect(await page.getByRole("heading", { name: "4 reviews due today" }).count()).toBe(1);
});

test("Enter starts the selected deck", async () => {
	const { page } = app;
	await page.keyboard.press("ArrowUp");
	await page.keyboard.press("Enter");

	await page.getByRole("heading", { level: 1, name: "Review" }).waitFor();
	await page.getByRole("progressbar", { name: "Session progress" }).waitFor();
	expect(await page.getByRole("navigation", { name: "Main" }).count()).toBe(0);
	await page.getByText("1 of 7").waitFor();
	await saveEvidence(page, "review-session");
	await atDefaultWindowSize(page, async () => {
		await page.getByRole("button", { name: "Toggle agent panel" }).click();
		await saveEvidence(page, "review-with-agent");
		await page.getByRole("button", { name: "Toggle agent panel" }).click();
	});
	await page.getByRole("button", { name: "I don't know" }).click();
	await page.getByRole("button", { name: /^Again/ }).click();
	await page.getByText("2 of 8").waitFor();
	await page.getByRole("button", { name: "Undo last change" }).click();
	await page.getByText("1 of 7").waitFor();
	await page.keyboard.press("Escape");
	await deckRow("Spanish").waitFor();
}, 15000);

test("the page of a deck reports its cards from the collection", async () => {
	const { page } = app;
	await deckRow("Spanish").dblclick();
	await page.getByRole("heading", { level: 1, name: "Spanish" }).waitFor();

	for (const badge of ["2 new", "1 learning", "4 due"]) {
		await page.getByText(badge, { exact: true }).waitFor();
	}
	expect(await page.getByRole("button", { name: "Study 7 cards" }).isEnabled()).toBe(true);
	expect(await page.getByRole("tab", { name: "Cards" }).textContent()).toBe("Cards8");

	const tiles = await page.locator("dl").allTextContents();
	expect(tiles).toEqual([
		"Total cards84 added this week",
		"Mature1interval of 21 days or more",
		"Young5interval under 21 days",
		"New2",
	]);
	expect(await region("Maturity").textContent()).toContain("Mature 1Young 5New 2");

	expect(await rowTexts("Recently added")).toEqual([
		"bendecirto bless2 h ago",
		"deshacerto undo2 h ago",
		"preverto foreseeYesterday",
		"satisfacerto satisfyYesterday",
		"asirto seize30 days ago",
		"erguirto straighten up30 days ago",
	]);
	expect(await rowTexts("Hardest cards")).toEqual(["caberto fit1 lapse"]);

	// Five reviewed cards are due today and one more within the month; new cards are not forecast.
	const bars = region("Forecast").getByRole("listitem");
	expect(await bars.count()).toBe(30);
	expect(await bars.first().getAttribute("aria-label")).toMatch(/: 5$/);
	expect(await region("Forecast").textContent()).toContain("Average 0.2 a day · peak 5 on ");

	await saveEvidence(page, "deck-detail");
});

test("the deck page fits the window that the app opens with", async () => {
	const { page } = app;
	await atDefaultWindowSize(page, async () => {
		const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
		expect(overflow).toBe(0);
		for (const name of ["Deck actions", "Add card", "Study 7 cards"]) {
			const box = await page.getByRole("button", { name }).boundingBox();
			expect(box).not.toBeNull();
			expect((box?.x ?? 0) + (box?.width ?? Infinity)).toBeLessThanOrEqual(1280);
		}
		await saveEvidence(page, "deck-detail-default-window");

		// With the agent panel open, the page keeps half of the window and still does not overflow.
		await page.getByRole("button", { name: "Toggle agent panel" }).click();
		await page.getByRole("complementary", { name: "Agent" }).waitFor();
		const studyButton = await page.getByRole("button", { name: "Study 7 cards" }).boundingBox();
		expect((studyButton?.x ?? 0) + (studyButton?.width ?? Infinity)).toBeLessThanOrEqual(640);
		await saveEvidence(page, "deck-detail-default-window-agent-panel");
		await page.getByRole("button", { name: "Toggle agent panel" }).click();
	});
});

test("the forecast can look further ahead", async () => {
	const forecast = region("Forecast");
	await forecast.getByRole("button", { name: "1 year" }).click();
	await forecast.getByRole("list", { name: "Reviews due in the next 1 year" }).waitFor();

	expect(await forecast.getByRole("listitem").count()).toBe(52);
	expect(await forecast.getByRole("button", { name: "1 year" }).getAttribute("aria-pressed")).toBe("true");
	expect(await forecast.getByRole("button", { name: "30 days" }).getAttribute("aria-pressed")).toBe("false");
	// Both the due cards and the one due later fall in the first weeks.
	expect(await forecast.getByRole("listitem").first().getAttribute("aria-label")).toMatch(/: 6$/);
});

test("the Cards tab lists every card of the deck", async () => {
	const { page } = app;
	await region("Recently added").getByRole("button", { name: "All cards" }).click();

	expect(await page.getByRole("tab", { name: "Cards" }).getAttribute("aria-selected")).toBe("true");
	expect(await rowTexts("Cards")).toEqual([
		"yacerto lie down",
		"caberto fit",
		"erguirto straighten up",
		"asirto seize",
		"satisfacerto satisfy",
		"preverto foresee",
		"deshacerto undo",
		"bendecirto bless",
	]);
	await saveEvidence(page, "deck-detail-cards");
});

test("Add card leads to the Add area", async () => {
	const { page } = app;
	await page.getByRole("button", { name: "Add card" }).click();
	await page.getByRole("heading", { level: 1, name: "Add" }).waitFor();
});
