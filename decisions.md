# Decisions

## 2026-12-19 · The product is named Anche
- Decided by: Claude, default
- Why: The project folder is named `anche`.
- Rejected: Leaving the product unnamed, which makes screens read as placeholders.
- Rests on: The working directory name.

## 2026-12-19 · Screens are designed at 2560 × 1440 points
- Decided by: Claude, default
- Why: This is the default scaled resolution of the 27-inch Studio Display (5120 × 2880 pixels at 2x).
- Rejected: 5120 × 2880, which would need every size doubled. 1440-wide frames, which waste the display.
- Rests on: Apple Studio Display specifications.

## 2026-12-19 · Primary buttons are ink, not blue
- Decided by: Claude, default
- Why: White text on the reference blue #316BFF has a contrast near 4.5:1, at the AA limit. The reference site also uses an ink primary button. Blue is kept for selection, focus and progress.
- Rejected: Blue primary buttons.
- Rests on: lemlist.com stylesheets, measured 2026-12-19; WCAG 2.2 SC 1.4.3.

## 2026-12-19 · Secondary text is darkened from the reference
- Decided by: Claude, default
- Why: The reference greys #7D7D7D and #95959D fall under 4.5:1 on white. Secondary text is #5C5C63 (about 6.6:1).
- Rejected: Using the reference greys unchanged.
- Rests on: WCAG 2.2 SC 1.4.3.

## 2026-12-19 · No streaks
- Decided by: Claude, default
- Why: A streak that can be lost punishes a missed day and drives study by loss aversion. A record of days studied gives the same information without the threat.
- Rejected: A streak counter with freeze days.
- Rests on: Intent anti-pattern catalog, Streak Manipulation.

## 2026-12-19 · Four grades are kept, each with its next interval shown
- Decided by: Claude, default
- Why: Anki users have years of history in four grades, and FSRS uses all four. Showing the interval on each key removes the guesswork that makes four grades confusing.
- Rejected: Two grades (pass, fail), which would discard information the scheduler uses.
- Rests on: The FSRS grade model; the Anki import requirement in context-anche.md.

## 2026-12-19 · The review screen has no sidebar
- Decided by: Claude, default
- Why: The session is one repeated decision. Navigation and statistics on screen compete with recall.
- Rejected: Keeping the shell during review.
- Rests on: context-anche.md, Users.

## 2026-12-19 · Settings surface four scheduling values
- Decided by: Claude, default
- Why: Anki's deck options are a known source of confusion. With FSRS, desired retention, daily limits and learning steps cover most needs, and each change shows its cost in reviews and minutes.
- Rejected: Exposing every scheduler parameter.
- Rests on: context-anche.md, Product.

## 2026-12-19 · The taste extraction went straight into penna
- Decided by: Claude, default
- Why: The request asked for the design system in penna. The values measured from lemlist.com are the Foundations page. No separate `taste/` HTML canvas was built.
- Rejected: Building the HTML taste canvas as well.
- Rests on: The request.

## 2026-12-19 · No usability testing has been done
- Decided by: Claude
- Why: The screens rest on known Anki pain points and general heuristics, not on interviews or tests with users.
- Rejected: Nothing.
- Rests on: None. A five-person test of Today, Review and Add cards is the first check to run.

## 2026-12-20 · The Zen layout is kept in two themes, light and dark
- Decided by: the designer
- Why: The designer preferred the light version after seeing dark as the default, and asked to keep both as separate pages.
- Rejected: Dark as the only default. Which theme the app opens in is not decided.
- Rests on: Pages "Zen · Light" and "Zen · Dark" in penna hold the same screens; the `dark` theme overrides semantic tokens only (Foundations 1.8).

## 2026-12-20 · In review, the user types or dictates an answer and a model grades it
- Decided by: the designer
- Why: The designer wants typed or dictated answers graded by a decision model instead of manual self-grading, with the question, the user's answer, the verdict and the card answer on one page.
- Rejected: Separate Question and Answer screens with four self-grade keys.
- Rests on: Review rows on "Zen · Light" and "Zen · Dark" in penna.

## 2026-12-20 · The model's grade can be changed, and grading can be skipped
- Decided by: Claude, default
- Why: A wrong model grade would mis-schedule the card, so the verdict lists its reasons, names the model, and offers the four grades on keys 1 to 4. If grading is slow or fails, the answer appears and the user grades the card.
- Rejected: A final model grade with no override.
- Rests on: Intent principle "respect user autonomy"; the "Undisclosed AI decisions" pattern in the anti-pattern catalog.

## 2026-12-20 · Offline use is not a priority; without a connection, review falls back to self-grading
- Decided by: the designer
- Why: The app is used mostly with a connection. Model grading and the agent need the network, so offline review shows the card answer and the four grade keys, as in Anki.
- Rejected: Local-first as a driving architecture characteristic.
- Rests on: Screen "Review · Offline · self-grade" on the Desktop pages in penna.

## 2026-12-20 · Anche is a desktop app with an agent panel on the right
- Decided by: the designer
- Why: The agent is a core part of the product. It reads and edits decks and cards, knows the current card, and gives lessons. It runs on the user's Claude subscription, which needs a local desktop process.
- Rejected: Web app first.
- Rests on: Pages "Desktop · Light" and "Desktop · Dark" in penna; window sized for a 2560 × 1440 display with 10 px AeroSpace gaps.

## 2026-12-20 · The agent proposes changes and the user applies them; it does not reveal an answer before the user checks it
- Decided by: Claude, default
- Why: Edits to decks change the user's study data, so each change set shows what will change and waits for Apply. During a question the agent can see the card, so it withholds the answer to keep recall honest.
- Rejected: Agent edits applied without confirmation.
- Rests on: Intent principle "respect user autonomy"; agent panel threads on the Desktop pages.

## 2026-12-20 · Only the agent panel follows affectUI and the Claude desktop app; it is 680 px wide
- Decided by: the designer
- Why: The designer asked for a wider, better agent panel and nothing else. A grey window frame with inset panels was tried without being asked for, and the designer rejected it.
- Rejected: The inset-panel window frame. The window is one flat surface with the agent panel docked on the right behind a hairline.
- Rests on: affectui.com CSS and screenshots, and a screenshot of the Claude desktop app, read on 2026-12-20; pages "Desktop · Light" and "Desktop · Dark" in penna.

## 2026-12-20 · The app is a modular monolith in a Bun monorepo, built on Electrobun
- Decided by: the designer
- Why: The designer wants Bun everywhere. Electrobun runs the main process on Bun, so one runtime covers the app, the scripts and the tests, and Bun's built-in SQLite needs no native build. A trial on 2026-12-20 confirmed that Drizzle on `bun:sqlite`, the Claude Agent SDK with the local Claude Code login, and Chromium remote debugging all work inside an Electrobun app.
- Rejected: Electron, which runs on Node and cannot use Bun at run time. Turborepo, because Bun workspaces are enough. TanStack Start, because it is built around a server and a desktop app has none.
- Rests on: Electrobun 2.0.8 documentation and the trial app; "Fundamentals of Software Architecture" and "Software Architecture: The Hard Parts" for the modular monolith.

## 2026-12-20 · The app bundles Chromium instead of using the system webview
- Decided by: Claude, default
- Why: Playwright and Bombadil drive Chromium only. Bundling it means the tests run on the same rendering engine that users get. The cost is a larger download.
- Rejected: The macOS system webview, which is smaller but cannot be driven by the test tools.
- Rests on: Electrobun "Bundling CEF" documentation; Bombadil manual, `browser test-external`.

## 2026-12-20 · The agent uses the Claude Agent SDK and the user's own Claude Code login
- Decided by: the designer
- Why: The designer wants the agent to use their Claude subscription, as T3 Code does. T3 Code drives the locally installed, signed-in Claude Code through the Agent SDK and has no login of its own.
- Rejected: An API key entered in the app.
- Rests on: `pingdotgg/t3code` README and `ClaudeProvider.ts`, read on 2026-12-20; the trial, which reported subscription type "Claude Max".

## 2026-12-20 · CI runs the fast checks; the full suite runs locally and is required to merge
- Decided by: the designer
- Why: End-to-end tests in CI slow every pull request. `bun run verify` runs the full suite on the developer's machine and posts the `verify/local` status on the commit. `main` requires that status and the CI check.
- Rejected: End-to-end tests in CI. A pre-push hook that runs the full suite, because it slows every push.
- Rests on: `scripts/verify.ts`, `.github/workflows/ci.yml`, `lefthook.yml`.

## 2026-12-20 · Tests lean on integration and property-based tests
- Decided by: the designer
- Why: The designer prefers tests that drive real behaviour through public interfaces. Property-based tests cover the scheduler and undo with fast-check, and the user interface with Bombadil.
- Rejected: Unit tests that mock internal modules.
- Rests on: pstack principle "Test behavior, not implementation"; Bombadil manual 0.9.

## 2026-12-20 · Scheduling uses FSRS
- Decided by: the designer
- Why: FSRS is Anki's current default. It models forgetting per card and needs fewer reviews for the same recall.
- Rejected: SM-2, which is simpler but less accurate.
- Rests on: The designer's answer on 2026-12-20.

## 2026-12-20 · Every edit is a command, and undo restores recorded row images
- Decided by: Claude, default
- Why: The interface and the agent send the same commands to one module, so every edit is validated and undoable in the same way. Undo restores the rows as they were before the command, so a new command needs no undo code of its own.
- Rejected: A hand-written inverse for each command, which each new command could get wrong. Database triggers, which would hide the logic in generated SQL.
- Rests on: `packages/core/src/journal.ts`; the property test "undoing every applied command restores each earlier state"; "A Philosophy of Software Design" on deep modules.

## 2026-12-20 · Spaced reviews are due for the whole study day, which ends at 04:00
- Decided by: Claude, default
- Why: FSRS gives due times to the minute. If reviews became due at their exact minute, they would trickle in during the day. A card in review is offered from the start of the study day in which it falls due. Learning cards keep their exact times, because their steps are minutes long. 04:00 matches Anki.
- Rejected: Exact due times for every card. Midnight as the day boundary, which splits a late-night session in two.
- Rests on: `packages/core/src/scheduling.ts`, `endOfStudyDay`.

## 2026-12-20 · Intervals have no random fuzz, and new cards have no daily limit yet
- Decided by: Claude, default
- Why: Without fuzz, one review always gives the same next date, which keeps tests exact. A daily limit for new cards belongs with the scheduling settings and is not built yet.
- Rejected: Enabling fuzz now.
- Rests on: `packages/core/src/scheduling.ts`; ts-fsrs 6.0.1, `DefaultScheduler({ enableFuzz: false })`, FSRS-7.
