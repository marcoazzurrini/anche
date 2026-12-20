/**
 * Saves screenshots of the app as evidence for a reviewer.
 *
 * Screenshots are taken at the size of the window in the penna design
 * (the 2560 × 1440 screen less the wallpaper margin), so each one can be laid
 * next to the design's own screenshot of the same screen.
 */
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import type { Page } from "playwright-core";

const EVIDENCE_DIRECTORY = resolve(import.meta.dir, "../../../.verify");
const DESIGN_WINDOW = { width: 2538, height: 1418 };
/** The frame that `src/bun/index.ts` gives a new window. */
const DEFAULT_WINDOW = { width: 1280, height: 800 };
/** Longer than the colour transitions of buttons, which would otherwise be caught halfway between appearances. */
const APPEARANCE_SETTLE_MS = 400;

/** Renders the window at the design's size from now on. Call once after launch. */
export async function useDesignSize(page: Page): Promise<void> {
	await mkdir(EVIDENCE_DIRECTORY, { recursive: true });
	await page.setViewportSize(DESIGN_WINDOW);
}

/**
 * Runs `check` with the window at the size the app opens with, then returns
 * to the design's size. Screenshots taken inside show the small layout.
 */
export async function atDefaultWindowSize(page: Page, check: () => Promise<void>): Promise<void> {
	await page.setViewportSize(DEFAULT_WINDOW);
	try {
		await check();
	} finally {
		await page.setViewportSize(DESIGN_WINDOW);
	}
}

/** Saves `.verify/<name>.png`, and `.verify/<name>-dark.png` with the dark appearance. */
export async function saveEvidence(page: Page, name: string): Promise<void> {
	// Fonts load on first use; a screenshot before that would show fallback fonts.
	await page.evaluate(() => document.fonts.ready);
	await page.screenshot({ path: resolve(EVIDENCE_DIRECTORY, `${name}.png`) });
	await page.emulateMedia({ colorScheme: "dark" });
	await page.waitForTimeout(APPEARANCE_SETTLE_MS);
	await page.screenshot({ path: resolve(EVIDENCE_DIRECTORY, `${name}-dark.png`) });
	await page.emulateMedia({ colorScheme: "light" });
	await page.waitForTimeout(APPEARANCE_SETTLE_MS);
}
