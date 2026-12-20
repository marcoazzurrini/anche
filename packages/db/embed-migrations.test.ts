import { expect, test } from "bun:test";
import { OUTPUT_FILE, renderMigrationsModule } from "./embed-migrations.ts";

test("the embedded migrations match the migrations folder", async () => {
	// A failure means the schema changed: run `bun run --filter @anche/db generate` and commit the result.
	expect(await Bun.file(OUTPUT_FILE).text()).toBe(await renderMigrationsModule());
});
