import { test, expect } from "bun:test";
import { parseRows } from "./rows.ts";
test("quoted fields, headings and reversed columns", () => {
	expect(parseRows('question,answer\n"red, blue","a\nb"', true, true).notes).toEqual([
		{ kind: "basic", front: "a\nb", back: "red, blue" },
	]);
	expect(parseRows("a\tb\nc\td").notes.length).toBe(2);
});
test("reject malformed files as a whole", () => {
	for (const bad of ["a,b\nbad", "a,b\nx, ", "a,b,c", 'a,"b']) expect(parseRows(bad).notes).toEqual([]);
});

import * as fc from "fast-check";
test("arbitrary delimited input never produces incomplete cards", () => {
	fc.assert(
		fc.property(
			fc.array(fc.constantFrom(",", '"', "\n", ";", "a", "\t", " ", "中", "\r"), { maxLength: 200 }),
			(chars) => {
				const result = parseRows(chars.join(""));
				if (result.error) expect(result.notes).toHaveLength(0);
				for (const row of result.notes) expect(Boolean(row.front.trim() && row.back.trim())).toBe(true);
			},
		),
		{ numRuns: 500 },
	);
});
