import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { voice } from "./voice.ts";

test("recording session owns its audio, rejects stale stops and cleans up on success and discard", async () => {
	const folder = mkdtempSync(join(tmpdir(), "anche-fixture-"));
	const recorder = join(folder, "record");
	const whisper = join(folder, "whisper");
	const cli = process.env["ANCHE_WHISPER_CLI"];
	const model = process.env["ANCHE_WHISPER_MODEL"];
	try {
		writeFileSync(
			recorder,
			'#!/bin/sh\necho "$1" > "$0.path"\necho audio > "$1"\necho ready\nread command\ntest "$command" = stop\n',
			{ mode: 0o700 },
		);
		writeFileSync(
			whisper,
			'#!/bin/sh\nfor path do :; done\ntest -s "$path" || exit 1\necho "  I think it is Paris " ',
			{ mode: 0o700 },
		);
		process.env["ANCHE_WHISPER_CLI"] = whisper;
		process.env["ANCHE_WHISPER_MODEL"] = whisper;
		for (const action of ["cancel", "stop"] as const) {
			expect(await voice({ action: "start", id: "one" }, recorder)).toEqual({ text: "" });
			const recording = readFileSync(recorder + ".path", "utf8").trim();
			expect(existsSync(recording)).toBe(true);
			expect(await voice({ action: "stop", id: "old" })).toHaveProperty("error");
			expect(await voice({ action, id: "one" })).toEqual({ text: action === "stop" ? "I think it is Paris" : "" });
			expect(existsSync(recording)).toBe(false);
		}
	} finally {
		await voice({ action: "cancel", id: "one" });
		if (cli === undefined) delete process.env["ANCHE_WHISPER_CLI"];
		else process.env["ANCHE_WHISPER_CLI"] = cli;
		if (model === undefined) delete process.env["ANCHE_WHISPER_MODEL"];
		else process.env["ANCHE_WHISPER_MODEL"] = model;
		rmSync(folder, { recursive: true, force: true });
	}
});
