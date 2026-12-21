import type { Database } from "bun:sqlite";
import { z } from "zod";

// Anki stores template HTML in fields 1 and 2 of its protobuf config.
export function protobuf(bytes: Uint8Array) {
	let pos = 0;
	function number() {
		let n = 0;
		for (let shift = 0; shift < 70 && pos < bytes.length; shift += 7) {
			const b = bytes[pos++] ?? 0;
			n += (b & 127) * 2 ** shift;
			if (b < 128) return n;
		}
		throw new Error("Malformed record");
	}
	const fields = new Map<number, Uint8Array[]>();
	while (pos < bytes.length) {
		const key = number(),
			id = Math.floor(key / 8);
		switch (key % 8) {
			case 0:
				number();
				break;
			case 1:
				pos += 8;
				break;
			case 5:
				pos += 4;
				break;
			case 2: {
				const size = number();
				const list = fields.get(id) ?? [];
				list.push(bytes.subarray(pos, pos + size));
				fields.set(id, list);
				pos += size;
				break;
			}
			default:
				throw new Error("Unknown record");
		}
		if (pos > bytes.length) throw new Error("Truncated record");
	}
	return fields;
}
type Template = { names: string[]; front: string; back: string };
export function templates(db: Database) {
	const map = new Map<string, Template>();
	if (db.query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='templates'").get()) {
		const fields = new Map<number, string[]>();
		for (const f of db.query("SELECT ntid,ord,name FROM fields NOT INDEXED").all() as {
			ntid: number;
			ord: number;
			name: string;
		}[]) {
			const names = fields.get(f.ntid) ?? [];
			names[f.ord] = f.name;
			fields.set(f.ntid, names);
		}
		for (const t of db.query("SELECT ntid,ord,config FROM templates").all() as {
			ntid: number;
			ord: number;
			config: Uint8Array;
		}[]) {
			const data = protobuf(t.config);
			const read = (id: number) => new TextDecoder().decode(data.get(id)?.[0]);
			map.set(t.ntid + ":" + t.ord, { names: fields.get(t.ntid) ?? [], front: read(1), back: read(2) });
		}
	} else if (db.query("SELECT 1 FROM pragma_table_info('col') WHERE name='models'").get()) {
		const models = z
			.record(
				z.string(),
				z.object({
					flds: z.array(z.object({ name: z.string() })),
					tmpls: z.array(z.object({ ord: z.number(), qfmt: z.string(), afmt: z.string() })),
				}),
			)
			.parse(JSON.parse(String((db.query("SELECT models FROM col").get() as { models: string }).models || "{}")));
		for (const [id, m] of Object.entries(models))
			for (const t of m.tmpls)
				map.set(id + ":" + t.ord, { names: m.flds.map((f) => f.name), front: t.qfmt, back: t.afmt });
	}
	return map;
}
export function render(t: Template, values: string[], deck: string, tags: string) {
	const fields = new Map(t.names.map((name, i) => [name, values[i] ?? ""]));
	fields.set("Tags", tags);
	fields.set("Deck", deck);
	fields.set("Subdeck", deck.split("::").at(-1) ?? deck);
	function side(html: string) {
		let out = html;
		for (let i = 0; i < 8; i++) {
			const next = out.replace(/{{([#^])([^{}]+)}}([\s\S]*?){{\/\2}}/g, (_, op, key, body) =>
				Boolean(fields.get(key)?.trim()) === (op === "#") ? body : "",
			);
			if (next === out) break;
			out = next;
		}
		return out.replace(/{{([^{}]+)}}/g, (_, key: string) => fields.get(key.split(":").at(-1)?.trim() ?? "") ?? "");
	}
	return [side(t.front), side(t.back)] as const;
}
