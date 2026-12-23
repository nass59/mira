# ADR-0011: Use a versioned event envelope with upcasters

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Superseded by [ADR-0021](0021-mira-is-a-read-only-view-of-the-factory.md) | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
Events are never edited, so their shape lasts forever. Traceability needs every event tied to what caused it, in a reliable order.

## Decision
We will give every event one envelope, and evolve event types by versioning with upcasters. Old events stay as written, and any decision traces back to its request.

| Field | Meaning |
| --- | --- |
| `id` | UUIDv7, unique and time-sortable |
| `seq` | Per-project integer, +1 for each event; the true order |
| `type`, `version` | e.g. `gate.decided`, v1 |
| `occurredAt` | ISO timestamp |
| `actor` | `user`, `agent` (with role and run id) or `system` |
| `featureId` | Set on every event that belongs to a feature |
| `causationId` | The event that caused this one |
| `payload` | Type-specific, validated by a schema on write and on read |

## Options considered
1. **Versioned types with upcasters** — additive changes keep the version; a breaking change bumps it and adds a converter from the previous version.
2. **Migrate stored events in place** — breaks append-only.
3. **Additive only, never break** — every breaking need becomes a new type name.

## Consequences
- **Positive:** `causationId` chains answer "why did this happen?"; `seq` gives total order and SSE resume ([ADR-0012](0012-http-and-sse-over-localhost.md)).
- **Negative:** upcasters accumulate and are kept forever.
- **Follow-ups:** payload schemas live next to the event types and are the trust boundary for stored data.

## Revisit when
More than five upcasters exist for one event type.

## Sources
- [PRD-0001: Mira MVP](../prd/0001-mira-mvp.md), [issue #1](https://github.com/nass59/mira/issues/1)
- Scoping and ADR session with Claude Code, 2026-12-15
