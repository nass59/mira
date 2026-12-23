# ADR-0020: Stream events per project, and let EventSource reconnect

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Superseded by [ADR-0021](0021-mira-is-a-read-only-view-of-the-factory.md) | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
`seq` is per project ([ADR-0011](0011-versioned-event-envelope-with-upcasters.md)), so a resume point from `Last-Event-ID` only means something inside one project's log. Slice 0 closed the stream on any error, because a new core launch gets a new port and token.

## Decision
We will serve one stream per project at `GET /projects/:id/events`. It starts at the head of the log, or after `Last-Event-ID`. The backlog read and the subscription happen in the same tick, so there is no gap and no duplicate. The UI lets `EventSource` reconnect by itself while the core lives. On each open and each event it refetches the projection instead of applying events itself. `GET /events` stays as the liveness stream for the core status.

## Options considered
1. **One stream per project, refetch on event** — resume ids are plain `seq`; the UI holds no projection logic.
2. **One global stream with `projectId:seq` ids** — one connection, but a composite resume id and filtering in the UI.
3. **Apply events in the UI** — one less request per event, but projection logic twice, in the core and in the UI.

## Consequences
- **Positive:** gap-free resume is tested at the core API (seam 1); the UI can't drift from the projections.
- **Negative:** one extra request per event; switching project reopens a stream.
- **Follow-ups:** none.

## Revisit when
Refetching shows up in a profile, for example during an agent run that streams many events.

## Sources
Issue [#3](https://github.com/nass59/mira/issues/3), implementation session with Claude Code, 2026-12-15; tested in `apps/core/src/api.test.ts`.
