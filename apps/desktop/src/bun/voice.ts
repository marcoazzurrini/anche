import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { VoiceResult } from "../shared/rpc.ts";

function whisper() {
	const cli = process.env["ANCHE_WHISPER_CLI"] || Bun.which("whisper-cli") || "/opt/homebrew/bin/whisper-cli";
	const model =
		process.env["ANCHE_WHISPER_MODEL"] || join(homedir(), ".cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin");
	return existsSync(cli) && existsSync(model) ? { cli, model } : null;
}

export async function transcribe(path: string, signal: AbortSignal): Promise<VoiceResult> {
	const tools = whisper();
	if (!tools) return { error: "Local Whisper or its model is missing. Type your answer instead." };
	const child = Bun.spawn([tools.cli, "-m", tools.model, "-nt", "-l", "en", "-f", path], {
		stdout: "pipe",
		stderr: "ignore",
		signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]),
	});
	const [code, output] = await Promise.all([child.exited, new Response(child.stdout).text()]);
	if (code !== 0) return { error: "Local transcription failed. Try again or type your answer." };
	const text = output.replace(/\s+/g, " ").trim();
	return text && !/^\[.*\]$/.test(text) ? { text } : { error: "No speech detected. Try again." };
}

function capture(id: string, binary: string) {
	const folder = mkdtempSync(join(tmpdir(), "anche-voice-"));
	const path = join(folder, "answer.wav");
	const controller = new AbortController();
	const dispose = () => rmSync(folder, { recursive: true, force: true });
	try {
		const child = Bun.spawn([binary, path], {
			stdin: "pipe",
			stdout: "pipe",
			stderr: "ignore",
			signal: controller.signal,
		});
		return {
			id,
			path,
			child,
			controller,
			dispose,
			phase: "starting" as "starting" | "recording" | "stopping",
			timer: setTimeout(() => controller.abort(), 45000),
		};
	} catch (error) {
		dispose();
		throw error;
	}
}

type Request = { action: "start" | "stop" | "cancel"; id: string };
let active: ReturnType<typeof capture> | undefined;
function cancel(session: ReturnType<typeof capture>) {
	clearTimeout(session.timer);
	session.controller.abort();
	session.dispose();
	if (active === session) active = undefined;
}
process.on("exit", () => {
	if (active) cancel(active);
});

export async function voice(
	{ action, id }: Request,
	recorder = join(dirname(process.execPath), "../Resources/app/recorder"),
): Promise<VoiceResult> {
	if (action === "start") {
		if (active) return { error: "Another recording is active." };
		if (!whisper()) return { error: "Install whisper-cli and its model to record locally." };
		try {
			const session = capture(id, recorder);
			active = session;
			const ready = await session.child.stdout.getReader().read();
			if (active !== session) return { error: "Recording cancelled." };
			if (ready.done) {
				const code = await session.child.exited;
				cancel(session);
				return {
					error:
						code === 2
							? "Allow Anche under System Settings → Privacy & Security → Microphone."
							: "Could not start recording. Check microphone access.",
				};
			}
			clearTimeout(session.timer);
			session.phase = "recording";
			session.timer = setTimeout(() => cancel(session), 130000);
			return { text: "" };
		} catch {
			if (active?.id === id) cancel(active);
			return { error: "Could not open the microphone. Check microphone access." };
		}
	}
	const session = active;
	if (!session || session.id !== id) return { error: "Recording has ended." };
	if (action === "cancel") {
		cancel(session);
		return { text: "" };
	}
	if (session.phase !== "recording") return { error: "Recording is not ready." };
	session.phase = "stopping";
	clearTimeout(session.timer);
	session.timer = setTimeout(() => cancel(session), 100000);
	try {
		session.child.stdin.write("stop\n");
		await session.child.stdin.end();
		if ((await session.child.exited) !== 0) return { error: "Recording interrupted. Please try again." };
		return await transcribe(session.path, session.controller.signal);
	} catch {
		return { error: "Could not transcribe. Try again or type your answer." };
	} finally {
		cancel(session);
	}
}
