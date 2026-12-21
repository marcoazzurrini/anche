import type { ElectrobunConfig } from "electrobun";

// End-to-end tests set this to drive the app over the Chrome DevTools Protocol.
const debugPort = process.env["ANCHE_DEBUG_PORT"];

const localBuild = process.env["ANCHE_LOCAL_BUILD"];

export default {
	app: {
		name: "Anche",
		identifier: "dev.anche.desktop",
		version: localBuild ? `0.1.${localBuild}` : "0.0.1",
	},
	release: localBuild ? { updateAuthority: "external" } : {},
	runtime: { activateOnLaunch: process.env["ANCHE_E2E_HIDDEN"] !== "1" },
	build: {
		mainProcess: "bun",
		bun: {
			entrypoint: "src/bun/index.ts",
		},
		// Vite builds the renderer into dist/, and Electrobun copies it into the app bundle.
		copy: {
			"dist/recorder": "recorder",
			"dist/index.html": "views/mainview/index.html",
			"dist/assets": "views/mainview/assets",
		},
		watchIgnore: ["dist/**"],
		mac: {
			...(localBuild ? { bundleMode: "expanded", createDmg: false } as const : {}),
			// Bundled Chromium gives one rendering engine for users and for tests.
			bundleCEF: true,
			defaultRenderer: "cef",
			...(debugPort === undefined ? {} : { chromiumFlags: { "remote-debugging-port": debugPort } }),
		},
	},
} satisfies ElectrobunConfig;
