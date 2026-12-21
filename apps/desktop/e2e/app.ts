/**
 * Launches the real desktop app for a test and connects to its window.
 *
 * Each call starts its own app instance on its own debug port with its own
 * collection in a temporary folder, so tests never drive an instance that the
 * developer has open and never touch the developer's data.
 */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { type Browser, type Page, chromium } from "playwright-core";
import type { Seed } from "../src/bun/seed.ts";

const APP_DIRECTORY = resolve(import.meta.dir, "..");
const STARTUP_TIMEOUT_MS = 120_000;
const SHUTDOWN_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 250;
const ACTION_TIMEOUT_MS = 3_000;

export type RunningApp = {
	/** The main window. */
	page: Page;
	/** Quits the app instance that this call started. */
	close: () => Promise<void>;
	restartForUpdate: () => Promise<RunningApp>;
};

async function findFreePort(): Promise<number> {
	const server = Bun.serve({ port: 0, fetch: () => new Response() });
	const port = server.port;
	await server.stop(true);
	if (port === undefined) {
		throw new Error("The operating system did not assign a port");
	}
	return port;
}

type DebugTarget = { type: string };

/** Resolves once the app has opened its debug port and its first window. */
async function waitForWindow(endpoint: string): Promise<void> {
	const deadline = Date.now() + STARTUP_TIMEOUT_MS;
	while (Date.now() < deadline) {
		const targets = await fetch(`${endpoint}/json/list`).then(
			(response) => response.json() as Promise<DebugTarget[]>,
			() => [],
		);
		if (targets.some((target) => target.type === "page")) return;
		await Bun.sleep(POLL_INTERVAL_MS);
	}
	throw new Error(`The app did not open a window at ${endpoint} within ${STARTUP_TIMEOUT_MS} ms`);
}

/** Stops the launcher and every process it started, and nothing else. */
function killProcessGroup(appProcess: Bun.Subprocess): void {
	try {
		process.kill(-appProcess.pid, "SIGTERM");
	} catch {
		// The group has already exited.
	}
}

async function quit(browser: Browser, appProcess: Bun.Subprocess, dataDirectory: string): Promise<void> {
	const session = await browser.newBrowserCDPSession();
	await session.send("Browser.close").catch(() => undefined);
	const exited = await Promise.race([
		appProcess.exited.then(() => true),
		Bun.sleep(SHUTDOWN_TIMEOUT_MS).then(() => false),
	]);
	if (!exited) {
		killProcessGroup(appProcess);
		await appProcess.exited;
	}
	await rm(dataDirectory, { recursive: true, force: true });
}

export type LaunchOptions = {
	/**
	 * Decks, notes and past reviews that the collection holds when the window
	 * opens. The app stores them through its own commands before it starts.
	 * Without a seed the collection is empty.
	 */
	seed?: Seed;
	archive?: Uint8Array;
};

export async function launchApp(options: LaunchOptions = {}): Promise<RunningApp> {
	return launchInDirectory(options, await mkdtemp(join(tmpdir(), "anche-e2e-")));
}
async function launchInDirectory({ seed, archive }: LaunchOptions, dataDirectory: string): Promise<RunningApp> {
	const port = await findFreePort();
	const endpoint = `http://127.0.0.1:${port}`;

	const seedEnvironment: Record<string, string> = {};
	if (archive) {
		const path = join(dataDirectory, "test.apkg");
		await writeFile(path, archive);
		seedEnvironment["ANCHE_TEST_ARCHIVE"] = path;
	}
	if (seed !== undefined) {
		const seedFile = join(dataDirectory, "seed.json");
		await writeFile(seedFile, JSON.stringify(seed));
		seedEnvironment["ANCHE_SEED_FILE"] = seedFile;
	}
	const appProcess = Bun.spawn(["bunx", "electrobun", "dev"], {
		cwd: APP_DIRECTORY,
		env: {
			...process.env,
			ANCHE_DEBUG_PORT: String(port),
			ANCHE_TEST_REVIEW: "1",
			ANCHE_DATA_DIR: dataDirectory,
			ANCHE_E2E_HIDDEN: process.env["ANCHE_E2E_SHOW"] === "1" ? "0" : "1",
			...seedEnvironment,
		},
		stdout: "ignore",
		stderr: "ignore",
		// A separate process group lets a failed test stop the whole app.
		detached: true,
	});

	try {
		await waitForWindow(endpoint);
		const browser = await chromium.connectOverCDP(endpoint);
		const page = browser.contexts().flatMap((context) => context.pages())[0];
		if (page === undefined) {
			throw new Error("Playwright connected to the app but found no window");
		}
		// Shorter than the test runner's own limit, so a failed wait reports which element was missing.
		page.setDefaultTimeout(ACTION_TIMEOUT_MS);
		return {
			page,
			close: () => quit(browser, appProcess, dataDirectory),
			restartForUpdate: async () => {
				await writeFile(join(dataDirectory, "restart-request"), "test");
				const exited = await Promise.race([appProcess.exited.then(() => true), Bun.sleep(6000).then(() => false)]);
				if (!exited) throw new Error("App did not prepare for update");
				return launchInDirectory({}, dataDirectory);
			},
		};
	} catch (error) {
		killProcessGroup(appProcess);
		await rm(dataDirectory, { recursive: true, force: true });
		throw error;
	}
}
