# ADR-0005: Build the UI with ui-sdk for React

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Accepted | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
The UI needs accessible inbox lists, dialogs, menus and a doc viewer with text selection. The user already builds interfaces with ui-sdk in `turborepo-nextjs`, with a skill that guides agents.

## Decision
We will build the UI with ui-sdk's React package, because it gives keyboard, focus and ARIA behaviour without imposing styles, and it matches the user's existing practice and agent skill.

## Options considered
1. **ui-sdk (React)** — known to the user, unstyled, agent-ready, and has a skill.
2. **shadcn/ui on Radix** — popular, but a second component approach next to the user's existing one.
3. **ui-sdk with another framework** — no gain; the reference project is React.

## Consequences
- **Positive:** one component approach across the user's projects.
- **Negative:** ui-sdk is younger than Radix; missing components are built from `@ui-sdk/core`.
- **Follow-ups:** copy or link the `ui-sdk` skill into this repo when scaffolding.

## Revisit when
ui-sdk lacks a component the MVP needs and building it from core takes more than a day.

## Sources
- [PRD-0001: Mira MVP](../prd/0001-mira-mvp.md), [issue #1](https://github.com/nass59/mira/issues/1)
- Scoping and ADR session with Claude Code, 2026-12-15 (choice stated by the user)
