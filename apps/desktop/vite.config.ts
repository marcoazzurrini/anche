import { resolve } from "node:path";
import stylex from "@stylexjs/unplugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [
		stylex({
			useCSSLayers: true,
			dev: process.env["NODE_ENV"] === "development",
			runtimeInjection: false,
			unstable_moduleResolution: { type: "commonJS", rootDir: resolve(import.meta.dirname, "../..") },
		}),
		react(),
	],
	root: "src/mainview",
	// The app loads the renderer from a views:// URL, so asset paths must be relative.
	base: "./",
	build: {
		outDir: "../../dist",
		emptyOutDir: true,
	},
});
