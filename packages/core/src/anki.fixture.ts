import { Database } from "bun:sqlite";
import { zipSync } from "fflate";
export const start = new Date(2026, 1, 1, 4);
export function archive(modern: boolean, queue = 2) {
	const db = new Database();
	db.run("CREATE TABLE col(crt integer,decks text)");
	db.run("INSERT INTO col VALUES (?,?)", [start.getTime() / 1000, JSON.stringify({ 1: { name: "Geography" } })]);
	if (modern) {
		db.run("CREATE TABLE decks(id integer,name text)");
		db.run("INSERT INTO decks VALUES(1,'Geography')");
	}
	db.run("CREATE TABLE notes(id integer,flds text)");
	db.run("INSERT INTO notes VALUES(5,?)", ["Italy\x1fRome"]);
	db.run(
		"CREATE TABLE cards(id integer,nid integer,did integer,ord integer,queue integer,due integer,ivl integer,reps integer,lapses integer,odid integer)",
	);
	db.run("INSERT INTO cards VALUES(7,5,1,0,?,28,27,1,0,0)", [queue]);
	db.run("CREATE TABLE revlog(id integer,cid integer,ease integer,ivl integer)");
	db.run("INSERT INTO revlog VALUES(?,7,3,27)", [start.getTime() + 86400000]);
	const bytes = db.serialize();
	db.close();
	return zipSync(
		modern
			? { "collection.anki21b": Bun.zstdCompressSync(bytes), "collection.anki2": new Uint8Array() }
			: { "collection.anki21": bytes },
	);
}
