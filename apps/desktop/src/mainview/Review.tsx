import { useVisibleCard } from "./visibleCard.ts";
import { restore, takeResume, trackReview } from "./resume.ts";
import { Face } from "./Face.tsx";
import { SessionBar, StateDot } from "./SessionBar.tsx";
import type { Rating, DeckSummary } from "@anche/core";
import { Button, IconButton, Kbd } from "@anche/ui";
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
const grades: Rating[] = ["again", "hard", "good", "easy"];
const review = sx.create({
	page: {
		width: "min(1120px, calc(100% - 32px))",
		margin: "0 auto",
		minHeight: "100%",
		boxSizing: "border-box",
		paddingBottom: 28,
		display: "flex",
		flexDirection: "column",
		containerType: "inline-size",
	},
	card: {
		display: "flex",
		flexDirection: "column",
		gap: 28,
		paddingBlock: "clamp(28px, calc(12vh - 68px), 64px) 32px",
		flexGrow: 1,
	},
	prompt: {
		display: "grid",
		gap: 14,
		borderBottomWidth: 1,
		borderBottomColor: t.lineStrong,
		borderBottomStyle: "solid",
		paddingBottom: 28,
	},
	question: { fontSize: "clamp(26px,3.2vw,40px)", fontWeight: 600, marginBlock: 0, lineHeight: 1.2 },
	reference: { fontSize: "clamp(22px, 1.25vw, 30px)", lineHeight: 1.55, letterSpacing: "-0.01em", color: t.text1 },
	label: { fontSize: 12, textTransform: "uppercase", fontWeight: 600, letterSpacing: "0.08em", color: t.text2 },
	history: { display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 500, color: t.text2 },
	input: { position: "relative", marginTop: 12 },
	answer: {
		display: "block",
		padding: "22px 64px 22px 24px",
		minHeight: 130,
		height: "clamp(156px, calc(29vh - 58px),260px)",
		marginTop: 0,
		fontSize: 20,
		borderRadius: 20,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: t.lineStrong,
		outline: "none",
		boxShadow: { default: t.shadowCard, ":focus": t.shadowFocus },
	},
	mic: { position: "absolute", bottom: 14, right: 14 },
	recording: { backgroundColor: t.dangerSoft, borderRadius: t.rFull },
	actions: { display: "grid", justifyItems: "center", gap: 14 },
	buttons: {
		display: "flex",
		justifyContent: "center",
		alignItems: "center",
		flexWrap: "wrap",
		gap: 10,
		width: "100%",
	},
	primary: { display: "grid", width: "min(320px,100%)" },
	keys: {
		display: "flex",
		justifyContent: "center",
		alignItems: "center",
		flexWrap: "wrap",
		gap: 12,
		color: t.text2,
		fontSize: 14,
	},
});
function lastSeen(at: number, last: number) {
	const days = Math.max(0, Math.floor((at - last) / 86400000));
	return days === 0 ? "today" : days === 1 ? "yesterday" : days + " days ago";
}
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
	const [session, start] = useState(() => {
		const saved = takeResume(deckId);
		return { at: saved?.at ?? Date.now(), answers: saved?.answers ?? ([] as Rating[]), saved };
	});
	useEffect(() => restore(null), []);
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
	useEffect(() => {
		function undoReview() {
			start((prev) => ({ ...prev, saved: null, answers: prev.answers.slice(0, -1) }));
		}
		window.addEventListener("anche:review-undone", undoReview);
		return () => window.removeEventListener("anche:review-undone", undoReview);
	}, []);
	return (
		<div {...sx.props(s.scroll)}>
			<section {...sx.props(review.page)}>
				{next.isError ? (
					<div>
						Could not load this card. <Button onClick={exit}>Back to decks</Button>
					</div>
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
				) : next.data && deck ? (
					<Question
						deck={deck}
						start={session.at}
						answers={session.answers}
						saved={session.saved?.cardId === next.data.id ? session.saved : null}
						exit={exit}
						source={decks?.find((d) => d.id === next.data?.deckId)?.name ?? ""}
						onRate={(rating) => start((prev) => ({ ...prev, saved: null, answers: [...prev.answers, rating] }))}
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
	deck,
	start,
	answers,
	saved,
	exit,
	card,
	at,
	source,
	onRate,
}: {
	deck: DeckSummary;
	start: number;
	answers: Rating[];
	saved: import("../shared/rpc.ts").ReviewSnapshot | null;
	exit: () => void;

	source: string;
	onRate: (r: Rating) => void;
	card: StudyCardMessage;
	at: number;
}) {
	const execute = useExecute();
	const [presented] = useState(at);
	const [draft, setDraft] = useState(saved?.draft ?? "");
	const [shown, show] = useState(saved?.shown ?? false);
	const [againOnly, setAgainOnly] = useState(saved?.againOnly ?? false);
	const [feedback, setFeedback] = useState<Feedback | null>(saved?.feedback ?? null);
	const defaultRating = againOnly ? "again" : feedback?.rating;
	useVisibleCard(card, source, shown, shown ? draft : "", feedback);
	const grader = useQuery({ queryKey: ["grader"], queryFn: () => collection.grader({}) });
	const voice = useVoice((text) => setDraft((previous) => [previous.trim(), text].filter(Boolean).join(" ")));
	const skipped = useRef(false);
	function revealLocally(unknownAnswer: boolean) {
		setAgainOnly(unknownAnswer && !checking);
		skipped.current = true;
		voice.cancel();
		setFeedback(null);
		show(true);
	}
	const [checking, check] = useState(false);
	useEffect(
		() =>
			trackReview(
				checking || voice.busy || execute.isPending
					? null
					: { deckId: deck.id, cardId: card.id, draft, shown, againOnly, feedback, at: start, answers },
			),
		[checking, voice.busy, execute.isPending, deck.id, card.id, draft, shown, againOnly, feedback, start, answers],
	);
	function rate(rating: Rating) {
		if (shown && !execute.isPending && (!againOnly || rating === "again"))
			void execute
				.mutateAsync({
					kind: "reviewCard",
					cardId: card.id,
					duration: Math.min(3600000, Math.max(0, Date.now() - presented)),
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
			if (
				e.repeat ||
				e.defaultPrevented ||
				document.querySelector('[data-review-editor],[role="menu"]') ||
				(e.target instanceof Element && e.target.closest('[role="dialog"],[role="menu"],aside'))
			)
				return;
			if (e.key === "Escape" && !voice.busy) {
				exit();
				return;
			}
			if (!shown && !checking && e.metaKey && ((e.shiftKey && e.code === "KeyR") || e.code === "KeyD")) {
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
			if (shown && e.key === "Enter" && defaultRating && !(e.target instanceof HTMLButtonElement)) {
				e.preventDefault();
				rate(defaultRating);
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
			if (!shown && (e.key === " " || e.key === "?") && !(e.target instanceof HTMLButtonElement)) {
				e.preventDefault();
				revealLocally(e.key === "?");
			}
		}
		document.addEventListener("keydown", key);
		return () => document.removeEventListener("keydown", key);
	});
	return (
		<>
			<SessionBar
				deck={deck}
				start={start}
				done={answers.length}
				exit={exit}
				card={card}
				locked={checking || voice.busy || execute.isPending}
			/>
			<article {...sx.props(review.card)}>
				<div {...sx.props(review.prompt)}>
					<div {...sx.props(s.spread)}>
						<span {...sx.props(review.label)}>{source}</span>
						<span {...sx.props(review.history)}>
							<StateDot status={card.history.status} />
							{card.history.status.charAt(0).toUpperCase() + card.history.status.slice(1)}
							{card.history.lastSeen !== null &&
								" · seen " +
									card.history.seen +
									(card.history.seen === 1 ? " time" : " times") +
									" · last seen " +
									lastSeen(at, card.history.lastSeen)}
						</span>
					</div>
					<h2 {...sx.props(s.question, review.question)}>
						<Face text={card.question} />
					</h2>
				</div>
				{shown ? (
					<>
						<div {...sx.props(review.label)}>Answer</div>
						<div aria-label="Reference answer" {...sx.props(s.copy, review.reference)}>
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
							<div {...sx.props(s.spread)}>
								<label htmlFor="review-answer" {...sx.props(review.label)}>
									Your answer
								</label>
								<span {...sx.props(review.history)}>A model grades what you write against the card.</span>
							</div>
							<div {...sx.props(review.input)}>
								<textarea
									id="review-answer"
									{...sx.props(s.field, review.answer)}
									rows={4}
									value={draft}
									disabled={checking || voice.busy}
									placeholder="Type what you remember, or dictate it."
									onChange={(e) => setDraft(e.target.value)}
								/>
								<div {...sx.props(review.mic, voice.phase === "recording" && review.recording)}>
									<IconButton
										icon={voice.phase === "recording" ? Square : Mic}
										label={voice.phase === "recording" ? "Stop recording (⌘D)" : "Record answer (⌘D)"}
										aria-keyshortcuts="Meta+D Meta+Shift+R"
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
							variant={g === (defaultRating ?? "good") ? "primary" : "secondary"}
							key={g}
							keyHint={String(i + 1)}
							disabled={execute.isPending || (againOnly && g !== "again")}
							onClick={() => rate(g)}
						>
							{g.charAt(0).toUpperCase() + g.slice(1) + " · " + interval(card.dueAfter[g] - at)}
						</Button>
					))}
				</div>
			) : (
				<div {...sx.props(review.actions)}>
					<div {...sx.props(review.buttons)}>
						<Button size="lg" variant="ghost" onClick={() => revealLocally(true)} keyHint="?">
							{checking ? "Skip grading" : "I don't know"}
						</Button>
						<div {...sx.props(review.primary)}>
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
					</div>
					<div {...sx.props(review.keys)}>
						<Kbd>⌘↵</Kbd>Check · <Kbd>⌘D</Kbd>Dictate · <Kbd>?</Kbd>I don't know · <Kbd>Esc</Kbd>End session
					</div>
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
	useVisibleCard(card, useDecks().data?.find((d) => d.id === deckId)?.name ?? "Practice", revealed);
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
							<div {...sx.props(s.copy, review.reference)}>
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
