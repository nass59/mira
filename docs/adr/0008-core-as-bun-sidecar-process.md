# ADR-0008: Run the core as a Bun-compiled sidecar process

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Accepted | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
The core runs agents, the workflow engine, git and the event log. Tauri's backend is Rust, and the agent SDK needs a JavaScript runtime. Agents should keep running when the window closes.

## Decision
We will run the core as a separate process, compiled with `bun build --compile` and shipped as a Tauri sidecar. One binary brings TypeScript, built-in SQLite and the agent SDK without bundling Node.

## Options considered
1. **Bun sidecar** — single executable, `bun:sqlite` built in, runs TypeScript directly, fast start.
2. **Node sidecar** — needs Node bundled (single-executable apps are rougher) and a native SQLite module.
3. **Core inside the WebView** — no file system, git or child processes.

## Consequences
- **Positive:** the core is headless, so test seam 1 drives it without the UI; work survives a closed window.
- **Negative:** the UI talks to the core over a local transport that must be secured ([ADR-0012](0012-http-and-sse-over-localhost.md)).
- **Follow-ups:** the Tauri shell plugin launches the sidecar from JavaScript and reads its port and token from stdout.

## Revisit when
Bun breaks compatibility with the agent SDK or with a dependency the core needs.

## Sources
- [PRD-0001: Mira MVP](../prd/0001-mira-mvp.md), [issue #1](https://github.com/nass59/mira/issues/1)
- Scoping and ADR session with Claude Code, 2026-12-15
