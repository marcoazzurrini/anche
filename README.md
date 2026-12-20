# Anche

A macOS flashcard app with FSRS scheduling, keyboard review, optional typed-answer grading and a Claude tutor.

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

Create a deck, then open Add for basic or cloze cards. Get decks previews a starter set. Import file takes two nonempty columns from CSV, TSV or text. Anki package preview supports basic and cloze collections up to 128 MB and 50,000 cards. It creates new decks and preserves source intervals, due dates and review logs. FSRS memory is reconstructed from ratings. Custom templates, media, filtered decks and suspended cards are unsupported. Confirm the preview before importing. A batch is one undo step.

Press Space outside text fields to reveal a card and 1 through 4 to rate it. Study ahead is an ungraded practice pass. Settings changes desired retention for future reviews. Stats counts every active rating, including learning steps.

Claude uses the signed-in local Claude Code executable. It receives recent conversation turns and proposes basic cards for approval. Check answer sends the current question, reference and response to OpenRouter when OPENROUTER_API_KEY is in the app environment. ANCHE_GRADER_MODEL overrides the default model. Local review needs neither provider.

Run `bun run --filter @anche/desktop build` for the local Apple Silicon bundle and disk image. The verification guide is in `.cursor/skills/verify-anche/SKILL.md`.
