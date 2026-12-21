import { unzipSync } from "fflate";
import { zstdDecompressSync } from "node:zlib";
import { protobuf } from "./templates.ts";
export type Assets = Map<string, Uint8Array>;
const allowed = new Set(["png", "jpg", "jpeg", "gif", "webp", "mp3", "ogg", "wav", "m4a", "mp4", "webm"]);
export function mediaResolver(bytes: Uint8Array, assets: Assets) {
	let lookup: Map<string, string> | undefined;
	function resolve() {
		const limit = 128 * 1024 * 1024;
		let budget = limit;
		const files = unzipSync(bytes, {
			filter: (f) => {
				if (!/^(media|\d+)$/.test(f.name)) return false;
				budget -= f.originalSize;
				if (budget < 0) throw new Error("Media too large");
				return true;
			},
		});
		function decode(b: Uint8Array) {
			const data =
				b[0] === 40 && b[1] === 181 && b[2] === 47 && b[3] === 253
					? zstdDecompressSync(b, { maxOutputLength: Math.max(1, budget) })
					: b;
			budget -= data.length;
			if (budget < 0) throw new Error("Media too large");
			return data;
		}
		budget = limit;
		const list = decode(files["media"] ?? new Uint8Array());
		const text = new TextDecoder();
		const names: Record<string, string> =
			list[0] === 123
				? JSON.parse(text.decode(list))
				: Object.fromEntries((protobuf(list).get(1) ?? []).map((b, i) => [i, text.decode(protobuf(b).get(1)?.[0])]));
		const result = new Map<string, string>();
		for (const [index, name] of Object.entries(names)) {
			const data = files[index],
				ext = name.split(".").at(-1)?.toLowerCase();
			if (!data || !ext || !allowed.has(ext)) continue;
			const content = decode(data);
			const key = new Bun.CryptoHasher("sha256").update(content).digest("hex") + "." + ext;
			assets.set(key, content);
			result.set(name, key);
		}
		return result;
	}
	return (html: string) =>
		html.replace(
			/\[sound:([^\]]+)\]|<(?:img|audio|video|source)\b[^>]*?\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>/gi,
			(_, sound, dq, sq, bare) => {
				lookup ??= resolve();
				const name = String(sound || dq || sq || bare).replaceAll("&amp;", "&");
				const key = lookup.get(name);
				return key ? "[media:" + key + "]" : "[Missing media: " + name + "]";
			},
		);
}
