# ADR-0004: PRDs live in docs/prd and are mirrored as GitHub issues

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Accepted | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
The `to-prd` skill publishes PRDs as GitHub issues. The project rule is that reasoning lives in docs, and Mira's own agents write PRDs to `docs/`.

## Decision
We will commit each PRD as Markdown in `docs/prd/` as the source of truth, and mirror it as a GitHub issue for tracking, because the reasoning must travel with the code.

## Options considered
1. **Docs as source, issue as mirror** — versioned with the code, and still visible in the tracker.
2. **Issue only** — the PRD lives outside git and outside Mira's own viewer.
3. **Docs only** — loses the tracker link that `to-issues` builds on.

## Consequences
- **Positive:** Mira's process for itself matches what its agents do.
- **Negative:** two copies; the issue may drift from the file.
- **Follow-ups:** an issue mirroring a PRD links to the file and says the file wins.

## Revisit when
The copies drift in practice, or Mira gains GitHub sync.

## Sources
- [PRD-0001: Mira MVP](../prd/0001-mira-mvp.md), [issue #1](https://github.com/nass59/mira/issues/1)
- Scoping and ADR session with Claude Code, 2026-12-15
