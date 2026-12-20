import Papa from "papaparse";
type Row = { kind: "basic"; front: string; back: string };
export function parseRows(raw: string, skip = false, reverse = false): { notes: Row[]; error?: string } {
	if (!raw.trim()) return { notes: [] };
	const result = Papa.parse<string[]>(raw, {
		skipEmptyLines: "greedy",
		delimitersToGuess: [",", "\t", ";"],
		preview: 10002,
	});
	const rows = result.data.slice(skip ? 1 : 0);
	if (result.errors.length || rows.length > 10000 || rows.some((r) => r.length !== 2 || r.some((v) => !v.trim())))
		return { notes: [], error: "Use two nonempty columns and at most 10,000 rows. Check quotes and separators." };
	return { notes: rows.map(([a = "", b = ""]) => ({ kind: "basic", front: reverse ? b : a, back: reverse ? a : b })) };
}
