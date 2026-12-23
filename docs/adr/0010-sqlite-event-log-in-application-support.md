# ADR-0010: Store the event log in SQLite under Application Support

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Superseded by [ADR-0021](0021-mira-is-a-read-only-view-of-the-factory.md) | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
The event log is append-only, needs crash safety, and the project feed filters by type, role and feature. The format doc puts it in the repo at `.mira/events.sqlite`, git-ignored, where a routine `git clean -xdf` would delete it.

## Decision
We will store one SQLite database per project at `~/Library/Application Support/Mira/projects/<project-id>/events.sqlite`. Production uses `bun:sqlite` and Vitest uses `node:sqlite`, behind a small driver adapter with shared SQL. SQLite gives transactions and indexed queries, and the location survives repo cleanups.

## Options considered
1. **SQLite in Application Support** — crash-safe (WAL), indexed filters, built into Bun.
2. **JSONL files** — readable with `cat`, but a crash can leave a partial line, and filters need full scans or a second index.
3. **PGlite** — real Postgres, but heavy and slower to start for one user.

## Consequences
- **Positive:** the local tier ([ADR-0002](0002-two-tier-traceability.md)) survives routine git commands.
- **Negative:** the log is binary; reading it needs the app or the `sqlite3` CLI.
- **Follow-ups:** `agent-team-format.md` is corrected: the repo keeps only `project.yaml`.

## Revisit when
The log exceeds about 1 GB per project, or the two SQLite drivers behave differently on a query.

## Sources
- [PRD-0001: Mira MVP](../prd/0001-mira-mvp.md), [issue #1](https://github.com/nass59/mira/issues/1)
- Scoping and ADR session with Claude Code, 2026-12-15
