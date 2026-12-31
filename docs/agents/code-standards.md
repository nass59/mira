# Code standards

How code is written here, by people and agents alike. The goal: code that is robust, reads like a book, and lets you add, change or delete one thing without breaking anything unrelated. Adapted from `turborepo-nextjs` ([ADR-0006](../adr/0006-toolchain-from-turborepo-nextjs.md)).

When a tool enforces a rule, the tool is the source of truth. This doc only names it.

## Enforced by tools

| Rule | Where |
|---|---|
| Strict TypeScript (`strict`, `noUncheckedIndexedAccess`, …) | `packages/typescript-config/base.json` |
| Formatting, tabs | `vp check` (`fmt` in `vite.config.ts`) |
| Braces on every `if`, `else` and loop | `vp check` (`curly`) |
| A blank line before `return`, `if`, loops, `switch`, `try`, and after a block | `vp check` (`readable/blank-lines`, `packages/lint-rules`) |
| Dependencies point one way: `apps/*` → `packages/*` | `bun run boundaries` (tags in each `turbo.json`) |
| Consistent dependency versions | `bun run check-dependencies` (sherif) |
| Zero lint and type warnings | `bun run lint`, `bun run typecheck` |

`bun run format` fixes the formatting rules. Run it twice if a new block appears: the blank line after it comes on the second pass.

Every new workspace package gets a `turbo.json` with its tag (`app` or `package`); copy one from a sibling.

## Robustness

Adapted from NASA/JPL's "Power of 10" for TypeScript.

- **Simple control flow.** Return early. Keep nesting to two levels or fewer. No clever one-liners.
- **Bounded loops.** Every loop and recursion has an obvious end. No `while (true)` without a cap.
- **Short functions.** About one screen (~60 lines). A component that is only markup may be longer.
- **Check at trust boundaries, trust the types inside.** HTTP requests, SSE payloads, stdout of a child process and the factory's logs are parsed with a Zod schema from `packages/contract` that fails loudly, or for a log says which one ([ADR-0015](../adr/0015-zod-for-schemas.md)). Code behind that parser does not re-check.
- **Smallest scope.** `const` by default. No module-level mutable state. Export only what another file imports.
- **Handle every result.** No floating promises (`void` marks a deliberate fire-and-forget), no empty `catch`. Handle the failure or let it throw.
- **Few escape hatches.** Each `any`, `as` or `!` has a comment saying why it is safe.

## Readable like a book

- Group a function's lines into short paragraphs, one idea each, separated by a blank line.
- Names over comments. A comment says *why*, never *what*.
- No nested ternaries; one `?:` at most per expression.
- Tests follow the same rules, with arrange, act and assert separated by blank lines.

## Tests

Vitest through `vp test`, at the seams the PRD names:

1. **The core API, headless:** call the HTTP handler and read the SSE stream, over factory logs written in a temp folder.
2. **What the screens compute from tasks**, as pure functions, and each screen rendered to HTML.
3. **One browser test of the main path**, `apps/desktop/src/main-path.test.ts`: open Mira, click a waiting task, and find the link to its pull request. The built window runs in Chrome over the real core, with factory logs in a temp folder. Only `gh` and the Tauri shell are fakes, so it does not cover the packaged app itself.

`bun run test` runs them all. The browser test needs Google Chrome installed, but no network, `gh` or factory. CI has no graphics card, so it skips the test that turns World: run it here when you change World. To run it alone: `cd apps/desktop && bun run test src/main-path.test.ts`.

- **New logic ships with tests**, written against its public functions, not its internals.
- **Every bug fix starts with a failing test** that reproduces the bug.
- **Test behaviour, not implementation.** No snapshots. Fake only what crosses the process boundary (whether a factory process lives, the clock, `EventSource`), never our own modules. A refactor that keeps behaviour breaks no test.
- **Tests run under Node**, so code under test takes its Bun-only parts as parameters (the server as a plain fetch handler).
- **Test names read like specs:** `it("refuses a request from another Origin, even with the token")`.
- **No coverage gate.** The rules above, checked in review, protect better than a percentage.

## Performance

- **Big O notes only where n can grow:** events in the log, projections, feed items, transcript lines. Also on a nested loop, a recursion, a sort or a search, or where a structure was chosen for its complexity. The note gives time (and space if it matters), the size of n, and how to scale:

  ```ts
  // O(n) in events since the last seq; a resume after a short drop replays a few hundred at most.
  ```

- **Pick the right structure up front** (a `Map` for lookups, not `.find()` in a loop). It costs nothing.
- **No micro-optimisation without a measurement.** Memoisation, caching or hand-tuned loops need a comment saying what was measured.
- **Styles:** Tailwind utilities, with only the colours and sizes in `apps/desktop/src/styles.css`. Plain CSS is for what they can't reach, such as an agent's report ([ADR-0022](../adr/0022-style-screens-with-tailwind.md)).
- **UI:** a Vite single-page app in the Tauri WebView. Follow the `ui-sdk` skill for components, and keep lists of events virtualized once they can pass a few hundred rows.

## Architecture

- **Dependencies point one way:** `apps/*` → `packages/*`. A package never imports an app ([ADR-0014](../adr/0014-two-apps-two-packages.md)).
- **Modules are folders with one public entry** in `packages/core`. Import a module only through that entry.
- **The factory's logs are the source of truth.** Every screen is computed from them, and Mira never writes them ([ADR-0021](../adr/0021-mira-is-a-read-only-view-of-the-factory.md)).
- **Pure core, I/O at the edges.** Logic is pure functions that are easy to test. File system, git, network, child processes and clock stay in thin outer layers in `apps/core`.
- **No custom Rust.** The Tauri shell stays generated, plus official plugins and config ([ADR-0007](../adr/0007-tauri-shell-no-custom-rust.md)).
- **Deep modules.** A small interface with real behaviour behind it. I/O behind a parameter so tests can swap it. No interface with a single implementation, no factory "for later".
- **Duplication.** Copying once is fine. The second identical copy of code that must stay in sync moves to a package. Code that only looks alike waits for a third use to show the right shape.
- **No barrel files.** Import from the file that defines the thing. A package's own entries in `package.json` `exports` are fine.

## Existing code

Judgement rules apply when you touch the code: a PR brings the parts it edits up to standard. No style-only refactor of code that has no tests.
