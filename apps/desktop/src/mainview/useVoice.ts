import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { collection } from "./collection.ts";

export function useVoice(append: (text: string) => void) {
	const session = useRef<string | null>(null);
	const [phase, setPhase] = useState<"idle" | "starting" | "recording" | "transcribing">("idle");
	const [elapsed, setElapsed] = useState(0);
	const [error, setError] = useState("");
	const busy = phase !== "idle";
	const discard = useCallback(() => {
		const id = session.current;
		session.current = null;
		if (id) void collection.voice({ action: "cancel", id }).catch(() => undefined);
	}, []);
	useEffect(() => {
		window.addEventListener("pagehide", discard);
		return () => {
			window.removeEventListener("pagehide", discard);
			discard();
		};
	}, [discard]);
	function cancel() {
		discard();
		setPhase("idle");
		setError("");
	}
	async function toggle() {
		if (phase !== "idle" && phase !== "recording") return;
		const action = phase === "idle" ? "start" : "stop";
		if (action === "start" && session.current) return;
		const id = session.current ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
		session.current = id;
		setError("");
		setPhase(action === "start" ? "starting" : "transcribing");
		try {
			const result = await collection.voice({ action, id });
			if (session.current !== id) return;
			if ("error" in result) setError(result.error);
			else if (action === "start") {
				setElapsed(0);
				setPhase("recording");
				return;
			} else append(result.text);
		} catch {
			if (session.current !== id) return;
			discard();
			setError("Voice unavailable. Type an answer or try again.");
		}
		session.current = null;
		setPhase("idle");
	}
	const stop = useEffectEvent(toggle);
	useEffect(() => {
		if (phase !== "recording") return;
		const started = Date.now();
		const tick = setInterval(() => {
			const seconds = Math.floor((Date.now() - started) / 1000);
			setElapsed(seconds);
			if (seconds >= 120) {
				clearInterval(tick);
				void stop();
			}
		}, 500);
		return () => clearInterval(tick);
	}, [phase]);
	return { busy, phase, error, elapsed, toggle, cancel };
}
