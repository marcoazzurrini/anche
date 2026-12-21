import { appendFileSync, statSync, renameSync } from "node:fs";
import { join } from "node:path";
/** Local timings only. Never serialize requests, responses, errors or card text. */
export function monitor(directory: string) {
	const path = join(directory, "operations.jsonl");
	return async function observe<T>(operation: "agent" | "voice" | "grade" | "command" | "undo", run: () => Promise<T> | T) {
		const start = performance.now();
		let completed = false;
		try {
			const result = await run();
			completed = true;
			return result;
		} finally {
			try {
				if ((statSync(path, { throwIfNoEntry: false })?.size ?? 0) > 2000000) renameSync(path, path + ".previous");
				appendFileSync(
					path,
					JSON.stringify({ time: new Date(), operation, completed, ms: Math.round(performance.now() - start) }) + "\n",
					{ mode: 0o600 },
				);
			} catch {
				/* Diagnostic storage must never interrupt a review. */
			}
		}
	};
}
