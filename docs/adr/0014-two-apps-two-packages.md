# ADR-0014: Lay out the monorepo as two apps and two packages

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Accepted | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
The core has six modules: event log, workflow engine, inbox, config loader, workspace and agent runtime adapter. The UI and the core share schemas. `turbo boundaries` enforces that apps depend on packages, never the reverse ([ADR-0006](0006-toolchain-from-turborepo-nextjs.md)).

## Decision
We will have `apps/desktop` (Tauri and React UI), `apps/core` (server and wiring), `packages/core` (all domain modules as folders) and `packages/contract` (shared schemas), because each module has one user today, and a package per module would add config without adding a boundary anyone needs.

## Options considered
1. **Two apps, two packages** — fewest moving parts; modules are folders with one public entry.
2. **One package per module** — enforced boundaries, but six `package.json`, `tsconfig` and `turbo.json` files for modules with a single consumer.
3. **One app with everything** — UI and core would share a build, against the process split of [ADR-0008](0008-core-as-bun-sidecar-process.md).

## Consequences
- **Positive:** small config surface; test seam 1 imports `packages/core` directly.
- **Negative:** module boundaries inside `packages/core` are kept by review, not by tooling.
- **Follow-ups:** none.

## Revisit when
A module gains a second consumer (another app, or a CLI), then split it into its own package.

## Sources
- [Mira MVP design doc](../design/mira-mvp.md)
- Design doc outline review with Claude Code, 2026-12-15
