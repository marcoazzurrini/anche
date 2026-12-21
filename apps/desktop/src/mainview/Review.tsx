import { Face } from "./Face.tsx";
import type { Rating } from "@anche/core";
import { Button, IconButton } from "@anche/ui";
import { Mic, Square } from "lucide-react";
import { tokens as t } from "@anche/ui/tokens.stylex";
import * as sx from "@stylexjs/stylex";
import { useQuery } from "@tanstack/react-query";
import { useParams, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useRef } from "react";
import { collection } from "./collection.ts";
import { useDecks, useExecute, useNotes } from "./queries.ts";
import { Page, styles as s } from "./workspace.tsx";
import { useVoice } from "./useVoice.ts";
import type { Feedback, StudyCardMessage } from "../shared/rpc.ts";
const review = sx.create({
	page: {
		width: "min(1120px, 90%)",
		margin: "0 auto",
		paddingBlock: "clamp(24px, 6vh, 96px)",
		display: "grid",
		gap: 24,
		gridTemplateColumns: "minmax(0, 1fr)",
	},
	title: { fontSize: 36 },
	card: { padding: "clamp(20px, 3vw, 48px)", boxShadow: t.shadowCard },
	input: { position: "relative" },
	answer: {
		display: "block",
		paddingRight: 60,
		minHeight: 88,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: t.lineStrong,
		outline: "none",
		boxShadow: { default: null, ":focus-visible": t.shadowFocus },
	},
	mic: { position: "absolute", bottom: 12, right: 12 },
	recording: { backgroundColor: t.dangerSoft, borderRadius: t.rFull },
});
const grades: Rating[] = ["again", "hard", "good", "easy"];
function interval(ms: number) {
	const minutes = Math.max(1, Math.round(ms / 60000));
	return minutes < 60
		? minutes + " min"
		: minutes < 1440
			? Math.round(minutes / 60) + " h"
			: Math.round(minutes / 1440) + " d";
}
export function Review() {
	const { deckId } = useParams({ from: "/review/$deckId" });
	const [session, start] = useState(() => ({ at: Date.now(), answers: [] as Rating[] }));
	const decks = useDecks().data;
	const deck = decks?.find((d) => d.id === deckId);
	const navigate = useNavigate();
	const next = useQuery({
		queryKey: ["collection", "review", deckId],
		enabled: !!deck,
		queryFn: () => collection.nextCard({ deckId: deck?.id ?? null }),
		refetchInterval: (q) => (q.state.data === null ? 15000 : false),
		gcTime: 0,
	});
	const exit = () => void navigate({ to: "/" });
	return (
		<div {...sx.props(s.scroll)}>
			<section {...sx.props(review.page)}>
				<header {...sx.props(s.spread)}>
					<h1 {...sx.props(s.title, review.title)}>Review</h1>
					<Button onClick={exit}>End session</Button>
				</header>
				{next.isError ? (
					"Could not load this card."
				) : next.data === null ? (
					<div {...sx.props(s.panel)}>
						<h2>Session complete</h2>
						<strong>
							{session.answers.length} reviews in {interval(Math.max(0, next.dataUpdatedAt - session.at))}
						</strong>
						<div {...sx.props(s.grid)}>
							{grades.map((g) => (
								<div key={g} {...sx.props(s.panel)}>
									{g.toUpperCase()}
									<strong>{session.answers.filter((x) => x === g).length}</strong>
								</div>
							))}
						</div>
						<span>Nothing due right now. Learning cards may return later today.</span>
						<Button variant="primary" onClick={exit}>
							Back to decks
						</Button>
					</div>
				) : next.data ? (
					<Question
						source={decks?.find((d) => d.id === next.data?.deckId)?.name ?? ""}
						onRate={(rating) => start((prev) => ({ ...prev, answers: [...prev.answers, rating] }))}
						key={next.data.id}
						card={next.data}
						at={next.dataUpdatedAt}
					/>
				) : (
					"Loading…"
				)}
			</section>
		</div>
	);
}
function Question({
	card,
	at,
	source,
	onRate,
}: {
	source: string;
	onRate: (r: Rating) => void;
	card: StudyCardMessage;
	at: number;
}) {
	const execute = useExecute();
	const [draft, setDraft] = useState("");
	const [shown, show] = useState(false);
	const [feedback, setFeedback] = useState<Feedback | null>(null);
	const grader = useQuery({ queryKey: ["grader"], queryFn: () => collection.grader({}) });
	const voice = useVoice((text) => setDraft((previous) => [previous.trim(), text].filter(Boolean).join(" ")));
	const skipped = useRef(false);
	function revealLocally() {
		skipped.current = true;
		voice.cancel();
		setFeedback(null);
		show(true);
	}
	const [checking, check] = useState(false);
	function rate(rating: Rating) {
		if (shown && !execute.isPending)
			void execute
				.mutateAsync({
					kind: "reviewCard",
					cardId: card.id,
					duration: Math.min(3600000, Math.max(0, Date.now() - at)),
					rating,
				})
				.then((r) => {
					if (r.kind === "applied") onRate(rating);
				})
				.catch(() => undefined);
	}
	async function reveal() {
		if (checking || voice.busy || shown || !grader.data) return;
		if (draft.trim()) {
			check(true);
			try {
				const result = await collection.grade({ cardId: card.id, deckId: card.deckId, answer: draft });
				if (!skipped.current) setFeedback(result);
			} catch {
				if (!skipped.current) setFeedback({ rating: null, model: "", reason: "Grade yourself." });
			}
			check(false);
		}
		show(true);
	}
	useEffect(() => {
		function key(e: KeyboardEvent) {
			if (e.repeat || e.defaultPrevented) return;
			if (!shown && !checking && e.metaKey && e.shiftKey && e.code === "KeyR") {
				e.preventDefault();
				void voice.toggle();
				return;
			}
			if (e.key === "Escape" && voice.busy) {
				voice.cancel();
				return;
			}
			if (!shown && e.metaKey && e.key === "Enter" && draft.trim()) {
				e.preventDefault();
				void reveal();
				return;
			}
			if (shown && e.key === "Enter" && feedback?.rating && !(e.target instanceof HTMLButtonElement)) {
				e.preventDefault();
				rate(feedback.rating);
				return;
			}
			if (
				e.metaKey ||
				e.ctrlKey ||
				e.altKey ||
				e.target instanceof HTMLSelectElement ||
				e.repeat ||
				e.target instanceof HTMLTextAreaElement ||
				e.target instanceof HTMLInputElement
			)
				return;
			const rating = grades[Number(e.key) - 1];
			if (shown && rating) rate(rating);
			if (!shown && e.key === " " && !(e.target instanceof HTMLButtonElement)) {
				e.preventDefault();
				revealLocally();
			}
		}
		document.addEventListener("keydown", key);
		return () => document.removeEventListener("keydown", key);
	});
	return (
		<>
			<article {...sx.props(s.panel, review.card)}>
				<div {...sx.props(s.spread)}>
					<span {...sx.props(s.badge)}>{source}</span>
					<span {...sx.props(s.muted)}>Question</span>
				</div>
				<h2 {...sx.props(s.question)}>
					<Face text={card.question} />
				</h2>
				{shown ? (
					<>
						<div {...sx.props(s.muted)}>Answer</div>
						<div {...sx.props(s.copy)}>
							<Face text={card.answer} />
						</div>
						{draft && <div {...sx.props(s.copy)}>Your answer · {draft}</div>}
						{feedback && (
							<div role="status" {...sx.props(s.panel)}>
								<div {...sx.props(s.spread)}>
									<strong>{feedback.rating ? "Suggested · " + feedback.rating.toUpperCase() : "Self-grade"}</strong>
									<span {...sx.props(s.muted)}>{feedback.model}</span>
								</div>
								<div>{feedback.reason}</div>
								{feedback.rating && (
									<div {...sx.props(s.muted)}>Enter accepts the suggestion. Choose 1–4 to override.</div>
								)}
							</div>
						)}
					</>
				) : (
					<>
						<div>
							<label htmlFor="review-answer">Your answer</label>
							<div {...sx.props(review.input)}>
								<textarea
									id="review-answer"
									{...sx.props(s.field, review.answer)}
									rows={4}
									value={draft}
									disabled={checking || voice.busy}
									placeholder="Type what you remember, or reveal the answer."
									onChange={(e) => setDraft(e.target.value)}
								/>
								<div {...sx.props(review.mic, voice.phase === "recording" && review.recording)}>
									<IconButton
										icon={voice.phase === "recording" ? Square : Mic}
										label={voice.phase === "recording" ? "Stop recording (⌘⇧R)" : "Record answer (⌘⇧R)"}
										aria-keyshortcuts="Meta+Shift+R"
										disabled={checking || voice.phase === "starting" || voice.phase === "transcribing"}
										onClick={() => void voice.toggle()}
									/>
								</div>
							</div>
						</div>
						{voice.busy && (
							<div {...sx.props(s.row)}>
								<span role="status">
									{voice.phase === "recording"
										? "Recording · " + voice.elapsed + "s / 120s"
										: voice.phase === "starting"
											? "Opening microphone…"
											: "Transcribing…"}
								</span>
								<Button onClick={voice.cancel} keyHint="Esc">
									Discard
								</Button>
							</div>
						)}
						{voice.error && <span role="alert">{voice.error}</span>}
					</>
				)}
			</article>
			{shown ? (
				<div {...sx.props(s.grid)}>
					{grades.map((g, i) => (
						<Button
							size="lg"
							variant={g === (feedback?.rating ?? "good") ? "primary" : "secondary"}
							key={g}
							keyHint={String(i + 1)}
							disabled={execute.isPending}
							onClick={() => rate(g)}
						>
							{g.charAt(0).toUpperCase() + g.slice(1) + " · " + interval(card.dueAfter[g] - at)}
						</Button>
					))}
				</div>
			) : (
				<div {...sx.props(s.spread)}>
					<Button onClick={revealLocally} keyHint="Space">
						{checking ? "Skip grading" : "Show answer"}
					</Button>
					<Button
						size="lg"
						variant="primary"
						disabled={!draft.trim() || checking || voice.busy || !grader.data}
						title={grader.data ? "Check with " + grader.data + " via OpenRouter" : undefined}
						onClick={() => void reveal()}
						keyHint="⌘↵"
					>
						{checking ? "Grading…" : "Check answer"}
					</Button>
				</div>
			)}
			{(execute.isError || execute.data?.kind === "rejected") && <p role="alert">Could not save your rating.</p>}
		</>
	);
}

/** One pass through a deck without moving its scheduled reviews. */
export function Practice() {
	const { deckId } = useParams({ from: "/practice/$deckId" });
	const notes = useNotes(deckId);
	const [index, advance] = useState(0);
	const cards = notes.data?.flatMap((n) => n.cards) ?? [];
	const card = cards[index];
	const [revealed, reveal] = useState(false);
	const navigate = useNavigate();
	return (
		<Page title="Study ahead" actions={<Button onClick={() => void navigate({ to: "/" })}>Back to decks</Button>}>
			<div {...sx.props(s.muted)}>Practice leaves your review schedule unchanged.</div>
			{notes.isPending ? (
				"Loading…"
			) : card ? (
				<article {...sx.props(s.panel)}>
					{index + 1} of {cards.length}
					<h2 {...sx.props(s.question)}>
						<Face text={card.question} />
					</h2>
					{revealed ? (
						<>
							<div {...sx.props(s.copy)}>
								<Face text={card.answer} />
							</div>
							<Button
								onClick={() => {
									advance(index + 1);
									reveal(false);
								}}
							>
								Next card
							</Button>
						</>
					) : (
						<Button onClick={() => reveal(true)}>Show answer</Button>
					)}
				</article>
			) : (
				"Practice complete"
			)}
		</Page>
	);
}
