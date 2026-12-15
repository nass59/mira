# ADR-0012: Connect UI and core with HTTP and SSE on localhost

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Accepted | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
The UI runs in WKWebView and the core is a Bun sidecar ([ADR-0008](0008-core-as-bun-sidecar-process.md)). Live updates only flow from the core to the UI. A localhost port is reachable by any local process and by web pages in the browser.

## Decision
We will use HTTP for commands and queries, and Server-Sent Events for live events and chat streams, resuming with `Last-Event-ID` set to `seq`. The traffic is one-way, and SSE reconnects on its own.

The port is secured in four ways:

- the core binds `127.0.0.1` only, on a random port;
- it prints the port and a per-launch secret token on stdout, which the shell reads;
- every request must carry the token;
- requests with an unexpected `Host` or `Origin` header are refused.

## Options considered
1. **HTTP + SSE** — matches one-way traffic, reconnects by itself, resumes without gaps by `seq`.
2. **WebSocket** — two-way traffic we don't need; reconnect and replay are ours to write.
3. **Tauri IPC through Rust** — needs custom Rust ([ADR-0007](0007-tauri-shell-no-custom-rust.md)).

## Consequences
- **Positive:** simple and debuggable with `curl`; DNS rebinding and cross-site requests are blocked.
- **Negative:** two mechanisms (HTTP and SSE) instead of one.
- **Follow-ups:** test seam 1 checks the token, Host and Origin rules.

## Revisit when
The UI needs to push a high rate of messages to the core, such as collaborative editing.

## Sources
- [PRD-0001: Mira MVP](../prd/0001-mira-mvp.md), [issue #1](https://github.com/nass59/mira/issues/1)
- Scoping and ADR session with Claude Code, 2026-12-15
