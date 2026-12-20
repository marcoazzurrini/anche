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
