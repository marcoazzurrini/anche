/**
 * Launches the real desktop app for a test and connects to its window.
 *
 * Each call starts its own app instance on its own debug port with an empty
 * collection in a temporary folder, so tests never drive an instance that the
 * developer has open and never touch the developer's data.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { type Browser, type Page, chromium } from "playwright-core";

const APP_DIRECTORY = resolve(import.meta.dir, "..");
const STARTUP_TIMEOUT_MS = 120_000;
const SHUTDOWN_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 250;

export type RunningApp = {
	/** The main window. */
	page: Page;
	/** Quits the app instance that this call started. */
	close: () => Promise<void>;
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

export async function launchApp(): Promise<RunningApp> {
	const port = await findFreePort();
	const endpoint = `http://127.0.0.1:${port}`;
	const dataDirectory = await mkdtemp(join(tmpdir(), "anche-e2e-"));
	const appProcess = Bun.spawn(["bunx", "electrobun", "dev"], {
		cwd: APP_DIRECTORY,
		env: { ...process.env, ANCHE_DEBUG_PORT: String(port), ANCHE_DATA_DIR: dataDirectory },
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
		return { page, close: () => quit(browser, appProcess, dataDirectory) };
	} catch (error) {
		killProcessGroup(appProcess);
		await rm(dataDirectory, { recursive: true, force: true });
		throw error;
	}
}
