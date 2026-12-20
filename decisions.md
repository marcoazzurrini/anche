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

## 2026-12-20 · The window shows only what the collection can compute; the rest of the Decks design waits
- Decided by: Claude, default
- Why: A figure the app cannot compute would be invented. There is no review log, so "Studied 46 cards in 39 minutes today", "About 22 minutes" and "True retention" are left out. Sync and the agent do not exist, so the "Synced" status and the agent panel's account, model and suggestions are left out, and the panel's controls are disabled. Decks have no description or icon, so the deck page shows the name and one generic icon. Import, shared decks, study ahead and deck options are disabled buttons until they are built.
- Rejected: Placeholder numbers or a fixed "Synced" label, which read as real. Hiding the unbuilt buttons, which would move the layout away from the design.
- Rests on: Pages "Desktop · Light" and "Desktop · Dark", row "01 Decks", in penna; `packages/core/src/anche.ts`.

## 2026-12-20 · The deck list is flat; nested decks are not built
- Decided by: Claude, default
- Why: The design draws decks inside decks, but core has no deck hierarchy and no designed screen creates or moves a sub-deck. Building it means a schema change, summed counts, and study and delete rules for a tree, with no control to reach them.
- Rejected: Faking a hierarchy from names with a separator, as Anki does with "::", which the design does not show.
- Rests on: "Decks · Cards due" in penna; `packages/db/src/schema.ts`.

## 2026-12-20 · Deck names are asked in a dialog; deleting a deck needs no confirmation
- Decided by: Claude, default
- Why: The design shows the Create deck buttons but not what follows, and shows no rename or delete control. A dialog with one field follows the designed dialog and input. Rename and delete sit in the deck page's "…" menu, which the design draws without content. Delete acts at once and answers with a toast that offers Undo, as the Components page asks for every destructive action; ⌘Z undoes the last change anywhere in the app.
- Rejected: A confirmation dialog for delete, which the Patterns page lists as a thing not to do when Undo exists. Renaming in place on the heading, which has no designed state.
- Rests on: Components page, "Overlays and feedback"; Patterns page, "Forms and feedback"; `apps/desktop/src/mainview/decks/DeckNameDialog.tsx`.

## 2026-12-20 · The agent panel starts closed
- Decided by: Claude, default
- Why: The panel is 680 px wide and the window opens at 1280 px, so an open panel that cannot do anything yet would take half of the window. It is at most half of the window's width.
- Rejected: Open at first, as every designed screen shows it. Revisit when the agent works.
- Rests on: `apps/desktop/src/mainview/shell/AppShell.tsx`; `apps/desktop/src/bun/index.ts`, window frame.

## 2026-12-20 · The forecast leaves out new cards, and a mature card has an interval of 21 days or more
- Decided by: Claude, default
- Why: Nothing limits new cards per day yet, so no day can be given to them. The forecast counts reviewed cards on the study day they fall due, with overdue cards on today. 21 days is Anki's line between young and mature and is the figure the design prints.
- Rejected: Spreading new cards at an assumed 20 a day, which the design mentions but no setting provides.
- Rests on: `packages/core/src/anche.ts`, `forecast` and `deckOverview`; "Decks · Deck detail" in penna.

## 2026-12-20 · Fonts are bundled from Fontsource and renamed at build time
- Decided by: Claude, default
- Why: The app must work offline. Fontsource ships each variable font split by script, so only the needed files load. It names the families "Inter Variable" and so on, while the generated tokens name "Inter", so a Vite plugin renames the font faces.
- Rejected: Loading from Google Fonts, which needs a connection. Hand-written font-face rules, which would repeat the Unicode ranges of every script.
- Rests on: `apps/desktop/vite.config.ts`; `@fontsource-variable/inter` 5.3, `manrope` 5.3, `jetbrains-mono` 5.3.

## 2026-12-20 · End-to-end tests seed the collection through a file of plain data that the app applies with core commands
- Decided by: Claude, default
- Why: Screens with due, learned and forgotten cards need weeks of history. The test names a JSON file in `ANCHE_SEED_FILE`; the main process applies it at startup through `Anche.execute` with a clock set in the past, so seeded data is what real use would store. Screenshots are taken at the size of the designed window so they can be compared with penna.
- Rejected: Writing rows to the database from the test, which bypasses core. Driving weeks of reviews through the window, which is slow and needs the Review screen.
- Rests on: `apps/desktop/src/bun/seed.ts`; `apps/desktop/e2e/app.ts`, `launchApp`.

## Desktop study and editing

The grade buttons always leave scheduling to the user. OpenRouter gives advice only on explicit Check answer. Claude receives the conversation with built-in tools disabled. The user chooses where to add proposed cards and confirms the batch. Neither provider is needed for local review.

The initial statistics read active review entries in the undo journal. Keep the review summary prefix stable until a dedicated history migration replaces that projection. The retention target changes future FSRS calculations without rewriting existing due dates.

Local operation logs contain timing and completion only. One previous file is retained after rotation. No remote telemetry is enabled.

## Archive migration

A file selection produces a main-process snapshot. Only its identifier and a short preview cross into the window. Confirmation consumes the identifier once. Imported decks, cards, and source review records share one transaction and undo step. Separate new decks avoid silently overwriting a matching name.

The importer reads plain basic and numbered cloze fields and refuses unsupported card queues. It keeps original source card rows and review logs in a separate table. Existing collections need an additive migration. Future FSRS memory is estimated by replaying ratings. Current intervals and due dates are carried over, using the collection creation day for Anki day offsets.

## Personal macOS installation

The stable app lives in /Applications and keeps its collection under Electrobun user data. A user LaunchAgent checks the protected GitHub main branch every 15 minutes. A fresh clone and frozen install isolate builds from ongoing development. The build number follows the first-parent commit count. A successful build exchanges directories atomically on the same filesystem and retains the previous bundle. The small helper uses the Command Line Tools Python standard library for launchd property lists, file locking and Darwin renamex_np. The app and build remain on Bun.
