import { expect, test } from "bun:test";
import { DESIGN_FILE, OUTPUT_FILE, renderTokenFile } from "./sync-tokens.ts";

test("the committed token file matches the design file", async () => {
	const expected = renderTokenFile(await Bun.file(DESIGN_FILE).json());
	const committed = await Bun.file(OUTPUT_FILE).text();

	// A failure means the design changed: run `bun run tokens` and commit the result.
	expect(committed).toBe(expected);
});

test("a token with a dark value follows the system appearance", () => {
	const source = renderTokenFile({
		variables: { "bg-app": "#f6f6f6", "r-md": "8px" },
		themes: { dark: { "bg-app": "#161618" } },
	});

	expect(source).toContain('bgApp: { default: "#f6f6f6", [DARK]: "#161618" },');
	expect(source).toContain('rMd: "8px",');
});

test("a dark value for a token that does not exist is rejected", () => {
	const design = { variables: { "bg-app": "#f6f6f6" }, themes: { dark: { "bg-ap": "#161618" } } };

	expect(() => renderTokenFile(design)).toThrow("bg-ap");
});
