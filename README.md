# Anche

A spaced-repetition flashcard app for the desktop, with typed or dictated answers graded by a model and an agent that can edit decks and teach.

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
| `bun run e2e` | Launches the real app and drives it |
| `bun run verify` | Runs `check` and `e2e`, then posts the `verify/local` status on the current commit |
| `bun run tokens` | Regenerates `packages/ui/src/tokens.stylex.ts` from the design file |

## Workflow

1. Create a branch and open a pull request. Direct pushes to `main` are blocked.
2. CI runs the fast checks.
3. Before merging, commit, push, and run `bun run verify`. The pull request can merge once both the `check` and `verify/local` statuses pass.
