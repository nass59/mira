# ADR-0006: Reuse the turborepo-nextjs toolchain and code standards

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Accepted; package manager superseded by [ADR-0017](0017-bun-as-the-only-package-manager.md) | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
The constraints are TypeScript everywhere and a Turborepo monorepo. The user's `turborepo-nextjs` repo already has a proven setup and written code standards.

## Decision
We will copy its toolchain and standards, because one set of habits across projects beats a new one:

- pnpm workspaces and Turborepo, with `turbo boundaries` (apps depend on packages, never the reverse);
- Vite+ (`vp check`) for formatting and linting: tabs, `curly`, and the `blank-lines` rule;
- strict TypeScript from its `base.json`, sherif for dependency versions, Vitest for tests;
- its `code-standards.md`, adapted to Mira.

## Options considered
1. **Copy the reference setup** — proven, known, already enforced by tools.
2. **Biome, or ESLint with Prettier** — a different stack to maintain for no gain.
3. **Bun workspaces** — Bun is the runtime ([ADR-0008](0008-core-as-bun-sidecar-process.md)), but pnpm keeps parity with the reference repo.

## Consequences
- **Positive:** the same lint, format and test commands as the user's other repos.
- **Negative:** tests run on Node while production runs on Bun; Bun-only APIs need adapters ([ADR-0010](0010-sqlite-event-log-in-application-support.md)).
- **Follow-ups:** port `packages/lint-rules`, `packages/typescript-config` and `docs/agents/code-standards.md` when scaffolding.

## Revisit when
Running tests on Node hides a Bun-only bug that reaches the user.

## Sources
- [PRD-0001: Mira MVP](../prd/0001-mira-mvp.md), [issue #1](https://github.com/nass59/mira/issues/1)
- Scoping and ADR session with Claude Code, 2026-12-15 (choice stated by the user)
