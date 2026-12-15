# ADR-0017: Use Bun as the only package manager

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Accepted | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | [ADR-0006](0006-toolchain-from-turborepo-nextjs.md), package manager only |

## Context
[ADR-0006](0006-toolchain-from-turborepo-nextjs.md) took pnpm from the reference repo, while Bun already runs the core ([ADR-0008](0008-core-as-bun-sidecar-process.md)). Two tools means two lockfile formats, two config files and two sets of commands to learn.

pnpm gave us two protections we must keep: a 1-day minimum release age, which blocked a fresh turbo release while building #2, and strict `node_modules`, where a package imports only what it declares.

## Decision
We will use Bun workspaces, `bun install` and `bun run` for the whole repo, because one tool is simpler to maintain than two, and Bun keeps both protections.

`bunfig.toml` sets `minimumReleaseAge = 86400` (1 day) and `linker = "isolated"` (strict `node_modules`). The Vite and Vitest overrides of Vite+ move to `overrides` in the root `package.json`. Turborepo, `turbo boundaries`, Vite+ and sherif stay as in ADR-0006.

## Options considered
1. **Bun only** — one tool for runtime and installs, fast installs, same protections through `bunfig.toml`.
2. **pnpm for installs, Bun for the core** — parity with `turborepo-nextjs`, but two tools to keep in step.

## Consequences
- **Positive:** one tool and one lockfile (`bun.lock`); commands are `bun run dev`, `bun run lint` and so on.
- **Negative:** `turborepo-nextjs` and Mira no longer share commands; `pnpm` lines copied from it must be translated.
- **Follow-ups:** issue texts that say `pnpm …` mean `bun run …`.

## Revisit when
Bun drops a protection above, or a tool we need (Turborepo, Vite+, Tauri CLI) stops supporting Bun workspaces.

## Sources
Chat session of 2026-12-15, while building issue #2.
