## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the default label names: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Diagrams

Diagrams in this repo's docs are SVG files in `docs/images/<doc-slug>/`, drawn and checked with `.claude/skills/svg-diagram`. See ADR-0016.

### Domain docs

Single-context: one `CONTEXT.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Code standards

How code is written here: `docs/agents/code-standards.md`. Build UI with the `ui-sdk` skill in `.claude/skills/ui-sdk`.

### Commands

Before a pull request, run `bun run lint`, `bun run typecheck`, `bun run test`, `bun run boundaries` and `bun run check-dependencies`: CI runs the same ones. Format with `bun run format`.

`bun run screenshots` makes the README's pictures again: run it when a screen changes its look.

`bun run dev` opens Mira from source. `bun run build:app` makes `apps/desktop/src-tauri/target/release/bundle/macos/Mira.app`, which carries its own core; CI does not build it, so do it before a pull request that touches `src-tauri` or how the core starts.
