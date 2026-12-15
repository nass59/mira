# ADR-0018: Accept the core token in the query string

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Accepted | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
[ADR-0012](0012-http-and-sse-over-localhost.md) requires the per-launch token on every request. The browser's `EventSource`, which gives SSE its free reconnects, cannot send headers.

## Decision
We will accept the token either as `Authorization: Bearer <token>` or as a `?token=` query parameter, because that keeps the native `EventSource`. The UI uses the header for `fetch` and the query only for the event stream.

## Options considered
1. **Header or query** — native `EventSource`, a few lines in the guard.
2. **Header only, with a `fetch`-based SSE reader** — no token in URLs, but we write reconnect and parsing ourselves.
3. **A cookie** — the WebView and the core have different origins, so it needs `SameSite=None` on plain HTTP, which browsers refuse.

## Consequences
- **Positive:** the event stream stays a one-liner in the UI; the token check is the same constant-time comparison for both forms.
- **Negative:** the token can appear in URLs. It only lives for one launch and the core logs no URLs, so the risk stays local.
- **Follow-ups:** none.

## Revisit when
The core starts logging request URLs, or the token outlives a single launch.

## Sources
Chat session of 2026-12-15, issue #2; tested in `apps/core/src/server.test.ts`.
