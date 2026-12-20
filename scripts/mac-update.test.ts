import { expect, test } from "bun:test";

test.skipIf(process.platform !== "darwin")("macOS updater defers, validates and restores bundles", async () => {
	const result = Bun.spawn(["/usr/bin/python3", "-B", "scripts/mac_update_test.py"], { stderr: "inherit" });
	expect(await result.exited).toBe(0);
});
