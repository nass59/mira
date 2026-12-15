# ADR-0007: Use Tauri v2 as the desktop shell, with no custom Rust

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Accepted | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
Mira needs a macOS app with native notifications, a dock badge, and a window that can close while work continues. The constraint is TypeScript everywhere. The user prefers Tauri.

## Decision
We will use Tauri v2 as the shell, limited to the generated shell, official plugins (notifications, badge, shell for the sidecar) and config. No custom Rust code: it gives a small native app while all logic stays in TypeScript.

## Options considered
1. **Tauri v2** — about 15 MB, system WebView, and official plugins cover our needs.
2. **Electron** — Node in-process and mature, but about 150 MB and not the user's preference.
3. **Local web app in a browser tab** — no dock badge, and notifications stop when the tab closes.

## Consequences
- **Positive:** small app, native features, no Rust to maintain.
- **Negative:** WKWebView only (Safari engine), and two processes to coordinate ([ADR-0008](0008-core-as-bun-sidecar-process.md)).
- **Follow-ups:** review rejects new Rust files beyond the generated shell.

## Revisit when
A needed native feature has no official plugin and would require custom Rust.

## Sources
- [PRD-0001: Mira MVP](../prd/0001-mira-mvp.md), [issue #1](https://github.com/nass59/mira/issues/1)
- Scoping and ADR session with Claude Code, 2026-12-15
