import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { type RunningApp, launchApp } from "./app.ts";

const EVIDENCE_DIRECTORY = resolve(import.meta.dir, "../../../.verify");
const LAUNCH_TIMEOUT_MS = 150_000;

let app: RunningApp;

beforeAll(async () => {
	app = await launchApp();
}, LAUNCH_TIMEOUT_MS);

afterAll(async () => {
	await app.close();
});

test("the app opens a window that shows the empty deck list", async () => {
	await app.page.getByText("No decks yet.").waitFor();

	expect(await app.page.title()).toBe("Anche");
	expect(await app.page.getByRole("banner").textContent()).toBe("Anche");

	await mkdir(EVIDENCE_DIRECTORY, { recursive: true });
	await app.page.screenshot({ path: resolve(EVIDENCE_DIRECTORY, "smoke.png") });
});
