import { Archive } from "./Archive.tsx";
import type { NoteView, NoteContent } from "@anche/core";
import { Button, useToast } from "@anche/ui";
import * as sx from "@stylexjs/stylex";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { collection } from "./collection.ts";
import { useDecks, useExecute, useNotes } from "./queries.ts";
import { Page, styles as s } from "./workspace.tsx";
import { ForecastChart } from "./decks/ForecastChart.tsx";
import { DeckNameDialog } from "./decks/DeckNameDialog.tsx";
import { countOf } from "./format.ts";
import { parseRows } from "./rows.ts";
import { usePageKey } from "./decks/usePageKey.ts";

export function useDestination() {
	const decks = useDecks().data ?? [];
	const [id, set] = useState(() => sessionStorage.getItem("deck"));
	const deck = decks.find((d) => d.id === id) ?? decks[0];
	const [creating, create] = useState(false);
	const select = deck ? (
		<label>
			Deck
			<select
				{...sx.props(s.field)}
				value={deck.id}
				onChange={(e) => {
					set(e.target.value);
					sessionStorage.setItem("deck", e.target.value);
				}}
			>
				{decks.map((d) => (
					<option key={d.id} value={d.id}>
						{d.name}
					</option>
				))}
			</select>
		</label>
	) : (
		<>
			<Button onClick={() => create(true)}>Create a deck first</Button>
			<DeckNameDialog intent={creating ? { kind: "create" } : null} onClose={() => create(false)} onDone={set} />
		</>
	);
	return { deck, select };
}
function Editor({ deckId, note, done }: { deckId: string; note?: NoteView; done: () => void }) {
	const initial = note?.content;
	const [cloze, setCloze] = useState(initial?.kind === "cloze");
	const [front, setFront] = useState(initial?.kind === "basic" ? initial.front : (initial?.text ?? ""));
	const [back, setBack] = useState(initial?.kind === "basic" ? initial.back : "");
	const [error, setError] = useState("");
	const field = useRef<HTMLTextAreaElement>(null);
	const execute = useExecute();
	function save() {
		if (execute.isPending) return;
		const content: NoteContent = cloze ? { kind: "cloze", text: front } : { kind: "basic", front, back };
		execute.mutate(note ? { kind: "editNote", noteId: note.id, content } : { kind: "addNote", deckId, content }, {
			onSuccess: (r) => {
				if (r.kind === "rejected") {
					setError(cloze ? "Include a deletion such as {{c1::Paris}}." : "Fill in both sides.");
					return;
				}
				setFront("");
				setBack("");
				setError("");
				field.current?.focus();
				done();
			},
			onError: () => setError("Could not save your card."),
		});
	}
	function hide() {
		const el = field.current;
		if (!el || el.selectionStart === el.selectionEnd) {
			setError("Select the text to hide first.");
			return;
		}
		const number = 1 + Math.max(0, ...Array.from(front.matchAll(/\{\{c(\d+)::/g), (m) => Number(m[1])));
		setFront(
			front.slice(0, el.selectionStart) +
				"{{c" +
				number +
				"::" +
				front.slice(el.selectionStart, el.selectionEnd) +
				"}}" +
				front.slice(el.selectionEnd),
		);
		setError("");
	}
	return (
		<form
			{...sx.props(s.panel)}
			onSubmit={(e) => {
				e.preventDefault();
				save();
			}}
			onKeyDown={(e) => {
				if (e.metaKey && e.key === "Enter") {
					e.preventDefault();
					save();
				}
			}}
		>
			<div {...sx.props(s.row)}>
				Card type
				{["Basic", "Cloze"].map((label, i) => (
					<Button
						type="button"
						key={label}
						aria-pressed={cloze === !!i}
						variant={cloze === !!i ? "primary" : "secondary"}
						onClick={() => setCloze(!!i)}
					>
						{label}
					</Button>
				))}
			</div>
			<label>
				{cloze ? "Text" : "Front"}
				<textarea
					{...sx.props(s.field)}
					ref={field}
					rows={4}
					value={front}
					onChange={(e) => setFront(e.target.value)}
				/>
			</label>
			{cloze ? (
				<div>
					<Button type="button" onClick={hide}>
						Hide selection
					</Button>{" "}
					Use {"{{c1::answer}}"} for each deletion.
				</div>
			) : (
				<label>
					Back
					<textarea {...sx.props(s.field)} rows={4} value={back} onChange={(e) => setBack(e.target.value)} />
				</label>
			)}
			{error && <div role="alert">{error}</div>}
			<div {...sx.props(s.row)}>
				<Button type="submit" disabled={execute.isPending} variant="primary" keyHint="⌘↵" size="lg">
					{note ? "Save changes" : "Add card"}
				</Button>
				{note && (
					<Button type="button" onClick={done}>
						Cancel
					</Button>
				)}
			</div>
		</form>
	);
}
export function Add() {
	const { deck, select } = useDestination();
	const [count, set] = useState(0);
	const navigate = useNavigate();
	const done = () => void navigate({ to: "/" });
	usePageKey("Escape", done);
	return (
		<Page
			title="Add cards"
			actions={
				<div {...sx.props(s.row)}>
					<span role="status">{count} added this session</span>
					<Button onClick={done} keyHint="Esc">
						Done
					</Button>
				</div>
			}
		>
			{select}
			{deck && <Editor deckId={deck.id} done={() => set(count + 1)} />}
		</Page>
	);
}
export function Browse() {
	const { deck, select } = useDestination();
	const navigate = useNavigate();
	const add = () => void navigate({ to: "/add" });
	usePageKey("n", add);
	return (
		<Page
			title="Browse"
			actions={
				<Button variant="primary" keyHint="N" onClick={add}>
					Add card
				</Button>
			}
		>
			{select}
			{deck && <List key={deck.id} deckId={deck.id} />}
		</Page>
	);
}
function List({ deckId }: { deckId: string }) {
	const notes = useNotes(deckId);
	const [query, search] = useState("");
	const [edit, setEdit] = useState<NoteView>();
	const [ids, set] = useState<string[]>([]);
	const [confirm, ask] = useState(false);
	const execute = useExecute();
	const toast = useToast();
	const filtered =
		notes.data?.filter((n) =>
			n.cards.some((c) => (c.question + " " + c.answer).toLowerCase().includes(query.toLowerCase())),
		) ?? [];
	if (edit) return <Editor deckId={deckId} note={edit} done={() => setEdit(undefined)} />;
	return (
		<div {...sx.props(s.panel)}>
			<input
				type="search"
				aria-label="Search cards"
				placeholder="Search questions and answers"
				{...sx.props(s.field)}
				value={query}
				onChange={(e) => {
					search(e.target.value);
					set([]);
					ask(false);
				}}
			/>
			<div {...sx.props(s.spread)}>
				{countOf(filtered.length, "note")}
				{ids.length > 0 && (
					<div {...sx.props(s.row)}>
						{confirm && <Button onClick={() => ask(false)}>Cancel</Button>}
						<Button
							disabled={execute.isPending}
							onClick={() => {
								if (!confirm) {
									ask(true);
									return;
								}
								execute.mutate(
									{ kind: "deleteNotes", ids },
									{
										onSuccess: (r) => {
											set([]);
											ask(false);
											toast.show({
												message: r.kind === "applied" ? "Notes deleted · ⌘Z to undo" : "Selection changed",
											});
										},
									},
								);
							}}
						>
							{(confirm ? "Confirm deletion of " : "Delete ") + ids.length + " notes"}
						</Button>
					</div>
				)}
			</div>
			{filtered.map((n) => (
				<div key={n.id} {...sx.props(s.item)}>
					<input
						type="checkbox"
						aria-label={"Select " + n.cards[0]?.question}
						checked={ids.includes(n.id)}
						onChange={(e) => {
							ask(false);
							set(e.target.checked ? [...ids, n.id] : ids.filter((id) => id !== n.id));
						}}
					/>
					<span>{n.cards[0]?.question}</span>
					<span {...sx.props(s.muted)}>{n.cards[0]?.answer}</span>
					<Button onClick={() => setEdit(n)}>Edit</Button>
				</div>
			))}
		</div>
	);
}
const samples = [
	{ name: "World capitals", text: "Peru,Lima\nMongolia,Ulaanbaatar\nSlovenia,Ljubljana\nGhana,Accra\nPortugal,Lisbon" },
	{
		name: "Spanish verbs",
		text: "aprender,to learn\nescribir,to write\nleer,to read\nvolver,to return\nrecordar,to remember",
	},
	{ name: "Elements", text: "Na,Sodium\nFe,Iron\nK,Potassium\nAg,Silver\nCu,Copper" },
];
export function ImportPage({ starters = false }: { starters?: boolean }) {
	const { deck, select } = useDestination();
	const [raw, input] = useState("");
	const [skip, setSkip] = useState(false);
	const [reverse, flip] = useState(false);
	const execute = useExecute();
	const [message, set] = useState("");
	const parsed = parseRows(raw, skip, reverse);
	const notes = parsed.notes;
	return (
		<Page title={starters ? "Starter decks" : "Import"}>
			{!starters && <Archive />}
			{starters && (
				<div {...sx.props(s.grid)}>
					{samples.map((sample) => (
						<Button
							key={sample.name}
							onClick={() => {
								input(sample.text);
								set("");
								setSkip(false);
								flip(false);
							}}
						>
							{sample.name}
						</Button>
					))}
				</div>
			)}
			<div {...sx.props(s.panel)}>
				{select}
				<label>
					Choose a file · CSV, TSV or TXT
					<input
						{...sx.props(s.field)}
						type="file"
						accept=".csv,.tsv,.txt"
						onChange={async (e) => {
							const file = e.target.files?.[0];
							if (file) {
								input("");
								set("");
								if (file.size > 5000000) {
									set("Choose a file under 5 MB.");
									return;
								}
								input(await file.text());
							}
						}}
					/>
				</label>
				<label>
					Or paste text
					<textarea
						{...sx.props(s.field)}
						rows={4}
						value={raw}
						onChange={(e) => {
							input(e.target.value);
							set("");
						}}
					/>
				</label>
				<div {...sx.props(s.row)}>
					<label>
						<input type="checkbox" checked={skip} onChange={() => setSkip(!skip)} /> First row contains headings
					</label>
					<Button onClick={() => flip(!reverse)}>Swap columns</Button>
				</div>
				{parsed.error && <div role="alert">{parsed.error}</div>}
				{notes
					.slice(0, 5)
					.map((n, i) => ({ ...n, id: i }))
					.map((n) => (
						<div key={n.id} {...sx.props(s.grid)}>
							<strong>{n.front}</strong>
							{n.back}
						</div>
					))}
				<Button
					variant="primary"
					disabled={!deck || !notes.length || execute.isPending}
					onClick={() =>
						deck &&
						execute.mutate(
							{ kind: "addNotes", notes, deckId: deck.id },
							{
								onSuccess: (r) => {
									if (r.kind === "applied") {
										input("");
										set(r.summary + " · ⌘Z to undo");
									} else set("Import failed");
								},
							},
						)
					}
				>
					{"Import " + notes.length + " cards"}
				</Button>
				<div role="status">{message}</div>
			</div>
		</Page>
	);
}
export function Stats() {
	const { deck, select } = useDestination();
	const [days, range] = useState(30);
	const reviews = useQuery({ queryKey: ["collection", "reviews"], queryFn: () => collection.reviews({}) });
	const recent = reviews.data?.filter((r) => r.at >= reviews.dataUpdatedAt - days * 86400000) ?? [];
	const recalled = recent.filter((r) => r.rating !== "again").length;
	return (
		<Page
			title="Stats"
			actions={
				<div {...sx.props(s.row)}>
					{[7, 30, 365].map((d) => (
						<Button variant={days === d ? "primary" : "secondary"} key={d} onClick={() => range(d)}>
							{d + " days"}
						</Button>
					))}
				</div>
			}
		>
			<strong>All decks</strong>
			<div {...sx.props(s.grid)}>
				{Object.entries({
					Reviews: recent.length,
					"Recall (all ratings)": recent.length ? Math.round((100 * recalled) / recent.length) + "%" : "—",
					"Days studied": new Set(recent.map((r) => new Date(r.at).toDateString())).size,
				}).map(([label, value]) => (
					<div key={label} {...sx.props(s.panel)}>
						{label}
						<strong {...sx.props(s.title)}>{value}</strong>
					</div>
				))}
			</div>
			{select}
			{deck && (
				<div {...sx.props(s.panel)}>
					<strong>Upcoming reviews</strong>
					<ForecastChart deckId={deck.id} />
				</div>
			)}
		</Page>
	);
}
export function Settings() {
	const version = useQuery({ queryKey: ["appVersion"], queryFn: () => collection.appVersion({}) });
	const client = useQueryClient();
	const current = useQuery({ queryKey: ["retention"], queryFn: () => collection.retention({}) });
	const [pending, set] = useState(false);
	return (
		<Page title="Settings" actions={version.data && <span {...sx.props(s.muted)}>Anche {version.data}</span>}>
			<div {...sx.props(s.panel)}>
				<h2>Scheduling</h2>
				<label>
					Desired retention · all decks
					<select
						{...sx.props(s.field)}
						value={current.data ?? 90}
						disabled={!current.data || pending}
						onChange={async (e) => {
							set(true);
							try {
								await collection.retention({ percent: Number(e.target.value) });
								await client.invalidateQueries();
							} finally {
								set(false);
							}
						}}
					>
						{Array.from({ length: 18 }, (_, i) => (
							<option key={i} value={80 + i}>
								{80 + i}%
							</option>
						))}
					</select>
				</label>
				<span {...sx.props(s.muted)}>
					Higher targets mean more reviews. Changes save automatically and apply when cards are next graded.
				</span>
			</div>
			<div {...sx.props(s.panel)}>
				<strong>Shortcuts</strong>⌘Z · Undo the last change outside a text field
				<br />
				⌘↵ · Save a card or check an answer
				<br />
				Space · Reveal answer outside a text field
				<br />
				1–4 · Again, Hard, Good, Easy
			</div>
		</Page>
	);
}
