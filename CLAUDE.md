# Anche

A desktop spaced-repetition app. `README.md` lists the layout and commands. `decisions.md` records why things are the way they are; add an entry for each decision someone might reopen.

## Architecture

- `packages/core` is the only code that reads or changes the user's data. Every edit is a command sent to `Anche.execute`; reads are query methods on `Anche`. The interface and the agent both use it. Do not add a second path to the data.
- `packages/db` holds tables and migrations and is imported only by `core`. After a schema change run `bun run --filter @anche/db generate` and commit the result. No database has shipped, so regenerate the single first migration instead of adding new ones.
- `apps/desktop/src/bun` is the Electrobun main process (Bun). `apps/desktop/src/mainview` is the React window. They talk only through the typed requests in `apps/desktop/src/shared/rpc.ts`. Electrobun is not Electron; its API reference is in `apps/desktop/.hutch/devkit/api` after `electrobun prepare`.
- `packages/ui` holds design tokens and components. Tokens are generated from `.penna/project.json` by `bun run tokens`; never edit `tokens.stylex.ts` by hand and never hard-code a colour, radius, shadow or font that has a token.

## Design

The design lives in penna (`.penna/`). Build from the pages "Desktop · Light" and "Desktop · Dark". Use the penna MCP tools to read a screen (`read_skill` once, then `execute` with `Screenshot` and `Get`). Match the design; do not invent layout or copy. Styling uses StyleX; components build on Base UI (`@base-ui/react`).

## Code

- Follow "A Philosophy of Software Design": deep modules with small interfaces, information hiding, no pass-through layers. Write interface comments that say what a caller needs and cannot see from the signature. Do not write comments that repeat the code.
- TypeScript: discriminated unions with a `kind` field, branded identifiers produced only by parsing, `unknown` for outside data parsed with zod at the boundary, no `any`, no `as` except where a comment explains why it is safe, `satisfies` over `as`, exhaustive `switch` with `const _exhaustive: never`.
- No `console.log` in shipped code.

## Tests

- Test behaviour through public interfaces: `openAnche` with `IN_MEMORY` for core, the real app for end-to-end. Do not mock internal modules. Fake only what cannot run locally (OpenRouter, Claude).
- Use fast-check property tests for rules that must hold for any input. Extend `packages/core/src/anche.property.test.ts` when adding a command.
- End-to-end tests live in `apps/desktop/e2e` and launch the real app with `launchApp()`. Pass `launchApp({ seed })` for a collection with history; never write to the database from a test. They save screenshots to `.verify/` with `saveEvidence`, at the size of the designed window.
- After writing tests, break the code on purpose once or twice and confirm a test fails.

## Before a change is done

`bun run check` and `bun run e2e` must pass. Look at the screenshot of any screen you changed and compare it with the penna design.
