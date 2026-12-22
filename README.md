# Anche

A macOS flashcard app with FSRS scheduling, keyboard review, optional spoken and typed answer grading and a Claude tutor.

## Layout

```
apps/desktop    Electrobun app: Bun main process and React renderer
packages/core   The collection: commands, queries and undo. The only way to change data
packages/db     Database tables and migrations. Used only by core
packages/ui     Design tokens, generated from the penna design file, and the components built on them
scripts/        Token generator and the local verify script
.penna/         Design file (open with penna)
```

`decisions.md` records why the project is built this way.

## Requirements

- macOS on Apple Silicon
- [Bun](https://bun.sh) 1.4 or later
- The [GitHub CLI](https://cli.github.com), signed in, for `bun run verify`

## Commands

| Command | What it does |
| --- | --- |
| `bun install` | Installs dependencies and the git hooks |
| `bun run dev` | Builds and opens the desktop app |
| `bun run check` | Lint, type checks and fast tests. CI runs the same checks |
| `bun run e2e` | Drives the real app with its window hidden |
| `ANCHE_E2E_SHOW=1 bun run e2e` | Shows the test window for interactive debugging |
| `bun run verify` | Runs `check` and `e2e`, then posts the `verify/local` status on the current commit |
| `bun run tokens` | Regenerates `packages/ui/src/tokens.stylex.ts` from the design file |

## Workflow

1. Create a branch and open a pull request. Direct pushes to `main` are blocked.
2. CI runs the fast checks.
3. Before merging, commit, push, and run `bun run verify`. The pull request can merge once both the `check` and `verify/local` statuses pass.

## Studying

Create a deck, then open Add for basic or cloze cards. Use Group decks to study several top-level decks together. Studying the parent or a child updates the same cards. Deleting a parent promotes its children and deletes only notes stored directly in the parent.

Import file maps two columns from CSV, TSV or text. Anki packages support up to 128 MB and 50,000 cards. Check the preview before confirming. Anche reuses matching deck paths and skips previously imported notes. Import is one undo step. Tags, suspension, review logs and common media are retained. Filtered cards return to their source deck. FSRS memory is estimated from rating history. Custom templates are converted to study text. Scripts, custom styling and interactive add-ons do not run. Undo removes the imported rows but leaves cached media on disk.

Press Space outside text fields to reveal a card and 1 through 4 to rate it. Study ahead is an ungraded practice pass. Settings changes desired retention for future reviews. Stats can cover the entire collection, a parent or a child. Recall includes learning steps. True retention uses the first attempt per card per study day, excluding learning. Study days start at 4 am local time. Timing averages use only reviews with recorded durations.

Claude uses the signed-in local Claude Code executable. Sending a message in Review or Study ahead includes the current deck and question. After reveal it also includes the reference answer, any displayed response and grading feedback. Claude can query decks, search card text and tags, inspect 30-day statistics and forecast seven days of reviews. Tool results go to Claude. Only the person studying can approve proposed cards. The tutor has no shell or file tools.

The tutor uses one continuous conversation across cards, decks and app restarts. On upgrade it continues the most recently active conversation. Anche stores completed messages in study-chat.sqlite in the app data directory. Claude Code also keeps its own session files and automatically summarizes long sessions. If a session file expires, Anche supplies up to 24,000 recent characters from the saved messages. Drafts and pending card proposals are temporary. Local review works without an AI provider.

### Spoken answers and grading

During review, press ⌘D or ⌘⇧R, or click the microphone inside the answer field to begin. Use the same shortcut or click the stop icon to finish. Escape discards the take. macOS requests microphone access on first use. A take is limited to two minutes. English transcription uses local whisper.cpp. The editable transcript is appended to the draft. Audio is held in a private temporary directory and removed on completion or cancellation. The recording never goes to the grader.

Install whisper-cli and place the English-capable whisper.cpp model at `~/.cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin`, or set `ANCHE_WHISPER_CLI` and `ANCHE_WHISPER_MODEL` in the app environment. The macOS build uses swiftc and AVFoundation.

Check answer (⌘Enter) sends the question, reference and submitted text to the indicated provider. “I don’t know” (?) reveals the answer locally and selects Again as the only available rating. Click Again or press Enter or 1 to confirm. Escape ends the session when no recording or dialog is active. Enter accepts a suggestion and keys 1–4 override it. The model assesses completeness, accuracy, contradictions and effort. The app maps these to Again, Hard or Good. Easy is manual. Unclear answers and provider errors leave the rating to you.

The OpenRouter Decisions API defaults to `typesafe/jev-1.16`. Supply `OPENROUTER_API_KEY` or a private `~/.config/anche/openrouter.key` file (mode 600). Override with `ANCHE_GRADER_MODEL` using a decision model such as `cloudflare/clef`, `cloudflare/clef-flash` or `cloudflare/clef-2`. No chat model fallback is used.

To compare providers, run `bun apps/desktop/evaluate.ts typesafe/jev-1.16 cloudflare/clef-flash` with configured keys. This makes 18 billable synthetic requests per model. The examples exercise the rubric and are too small to estimate general accuracy.

Run `bun run --filter @anche/desktop build` for the local Apple Silicon bundle and disk image. The verification guide is in `.cursor/skills/verify-anche/SKILL.md`.

## Personal installation on Apple Silicon

Run `bun run install:mac` once from this checkout. This registers a per-user LaunchAgent and immediately checks GitHub. Requires Bun, Node, Apple Command Line Tools and write access to /Applications. The install is asynchronous. Open /Applications/Anche.app after the log reports Installed. Settings shows the installed version.

The job checks the protected main branch at login and every 15 minutes while logged in. It builds changed commits in the background. When Anche is open, it saves the current review, briefly restarts and reopens in the background. Draft text and the revealed answer are restored only if the same card is next. A private temporary file stores this state until startup. Recording, grading, unsaved agent work and editing defer the restart. The job retries pending updates each minute. A check can also be requested with `bun run update:mac`. The update log is at `~/Library/Application Support/AncheUpdater/update.log`.

- `bun run disable-updates:mac` unregisters the job. Do this before removing the app.
- `bun run rollback:mac` with Anche closed exchanges the current and previous app bundles and disables checks. It does not roll back your database. Check migration compatibility before downgrading.
- Run `bun run install:mac` again to re-enable updates, refresh the helper after changing it or register a new Node installation path.

This private workflow trusts code on marcoazzurrini/anche main and runs it as the logged-in user. It never uses the working checkout for background builds. Do not distribute this local build. Public distribution needs a separate signed, notarized release process.
