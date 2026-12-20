---
name: verify-anche
description: Drive the real Anche macOS desktop app with Playwright and verify collection changes in light and dark mode.
---
## Launch
From the repository root run `bun install --frozen-lockfile`, then `bun run e2e`. The desktop script prepares Electrobun and builds the renderer. Run one suite at a time because builds share an output directory. Tests launch hidden by default. Use `ANCHE_E2E_SHOW=1 bun run e2e` only when a visible window is requested. Each launch uses a temporary ANCHE_DATA_DIR and its own debug port.

## Doctor
Check `await page.title()` equals Anche and wait for the Decks link and either the No decks yet heading or the seeded Spanish row. Use only the page returned by launchApp in apps/desktop/e2e/app.ts. Never attach to a personal session.

## Drive
Use [the feature map](features/README.md) and apps/desktop/e2e/decks.test.ts. For a new journey call launchApp(), then useDesignSize(app.page). Use STUDIED_COLLECTION as the seed for overdue reviews. Use role and label locators. Do not send live model prompts during routine verification.

## Evidence
Use saveEvidence(page, name) before and after the action. Inspect both .verify/<name>.png and .verify/<name>-dark.png. Verify persistence by reloading and reading the affected screen. Report the exact failing locator and test output. Only substitute external providers.

## Cleanup
Call await app.close() in finally or afterAll. This removes the test directory and stops that process group. Confirm screenshots remain with `ls .verify`. Never kill by app name.
