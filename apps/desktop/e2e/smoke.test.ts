import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { type RunningApp, launchApp } from "./app.ts";

const EVIDENCE_DIRECTORY = resolve(import.meta.dir, "../../../.verify");
const LAUNCH_TIMEOUT_MS = 150_000;

let app: RunningApp;

beforeAll(async () => {
	app = await launchApp();
	await mkdir(EVIDENCE_DIRECTORY, { recursive: true });
}, LAUNCH_TIMEOUT_MS);

afterAll(async () => {
	await app.close();
});

test("the app opens a window that shows an empty collection", async () => {
	await app.page.getByText("No decks yet.").waitFor();

	expect(await app.page.title()).toBe("Anche");
	expect(await app.page.getByRole("banner").textContent()).toBe("Anche");
});

test("a deck created in the window is stored and listed with its counts", async () => {
	await app.page.getByLabel("New deck name").fill("Spanish");
	await app.page.getByRole("button", { name: "Create deck" }).click();

	const deck = app.page.getByRole("listitem").filter({ hasText: "Spanish" });
	await deck.waitFor();
	expect(await deck.textContent()).toContain("0 new · 0 learning · 0 to review");
	expect(await app.page.getByText("No decks yet.").count()).toBe(0);
	expect(await app.page.getByLabel("New deck name").inputValue()).toBe("");

	// A reload reads the list again from the main process, which proves the deck was stored there.
	await app.page.reload();
	await app.page.getByRole("listitem").filter({ hasText: "Spanish" }).waitFor();

	await app.page.screenshot({ path: resolve(EVIDENCE_DIRECTORY, "decks.png") });
});
