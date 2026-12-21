import { homedir } from "node:os";
import { join } from "node:path";
import { query } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import type { Reply } from "../shared/rpc.ts";
const reply = z.object({
	message: z.string(),
	cards: z.array(z.object({ front: z.string().trim().min(1), back: z.string().trim().min(1) })).max(100),
});
/** The model can only propose cards. The user picks a deck and confirms in the window. */
export async function ask(prompt: string): Promise<Reply> {
	const executable =
		Bun.which("claude") ??
		Bun.which("claude", { PATH: [join(homedir(), ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin"].join(":") });
	if (!executable) return { message: "Install Claude Code and sign in to use the agent.", cards: [] };
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), 110000);
	try {
		for await (const event of query({
			prompt,
			options: {
				pathToClaudeCodeExecutable: executable,
				abortController: controller,
				tools: [],
				persistSession: false,
				settingSources: [],
				systemPrompt:
					'You are a study tutor. You have no access to the collection. Reply only in JSON {"message":"your response","cards":[{"front":"question","back":"answer"}]}. Only suggest cards if requested. Otherwise return an empty cards array.',
			},
		})) {
			if (event.type === "result" && event.subtype === "success") {
				return reply.parse(JSON.parse(event.result.replace(/^```(?:json)?\s*|\s*```$/g, "")));
			}
		}
	} catch {
		/* Return a recoverable state without logging the prompt. */
	} finally {
		clearTimeout(timer);
	}
	return { message: "Claude could not respond. Check your Claude Code login and usage limits, then retry.", cards: [] };
}
