import Papa from "papaparse";
type Row = { kind: "basic"; front: string; back: string };
export function parseRows(
	raw: string,
	skip = false,
	reverse = false,
	mapping?: [number, number],
): { columns?: string[]; notes: Row[]; error?: string } {
	if (!raw.trim()) return { notes: [] };
	const result = Papa.parse<string[]>(raw, {
		skipEmptyLines: "greedy",
		delimitersToGuess: [",", "\t", ";"],
		preview: 10002,
	});
	const rows = result.data.slice(skip ? 1 : 0);
	const columns = result.data[0] ?? [];
	if (
		mapping &&
		columns.length > 1 &&
		mapping[0] !== mapping[1] &&
		!result.errors.length &&
		rows.length <= 10000 &&
		rows.every((r) => r.length === columns.length && r[mapping[0]]?.trim() && r[mapping[1]]?.trim())
	) {
		return {
			columns,
			notes: rows.map((r) => ({
				kind: "basic",
				front: r[reverse ? mapping[1] : mapping[0]] ?? "",
				back: r[reverse ? mapping[0] : mapping[1]] ?? "",
			})),
		};
	}
	if (
		mapping ||
		result.errors.length ||
		rows.length > 10000 ||
		rows.some((r) => r.length !== 2 || r.some((v) => !v.trim()))
	)
		return {
			columns,
			notes: [],
			error: "Select two different nonempty columns and at most 10,000 rows. Check quotes and separators.",
		};
	return { notes: rows.map(([a = "", b = ""]) => ({ kind: "basic", front: reverse ? b : a, back: reverse ? a : b })) };
}
