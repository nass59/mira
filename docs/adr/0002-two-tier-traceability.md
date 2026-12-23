# ADR-0002: Decision trail in git, operational detail in the local log

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Superseded by [ADR-0021](0021-mira-is-a-read-only-view-of-the-factory.md) | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
The role and team format calls the event log git-ignored and "rebuildable from git". But gate decisions, their reasons and reviewer findings exist only as events. If the log is lost, the "why" behind every decision goes with it.

Agent transcripts are large, noisy and can contain secrets, so committing them would pollute git history.

## Decision
We will write everything that explains a decision to git in the target repo: requests, PRD, design doc, ADRs, reviews, and gate decisions with reasons. Operational detail stays local only: run transcripts, tool calls, tokens, errors and chat. Losing the machine must cost transcripts, never decisions.

## Options considered
1. **Two tiers** — decisions survive in git; git stays readable and free of secrets.
2. **Everything local** — a lost disk loses all reasoning, which contradicts full traceability.
3. **Everything in git** — transcripts bloat history and can leak secrets.

## Consequences
- **Positive:** the decision trail travels with the code and survives the app.
- **Negative:** each decision is written twice (event and git file), and the two must agree.
- **Follow-ups:** `agent-team-format.md` is corrected: only the decision tier is rebuildable from git.

## Revisit when
The user needs to audit an agent's reasoning after a local log was lost, or wants transcripts backed up.

## Sources
- [PRD-0001: Mira MVP](../prd/0001-mira-mvp.md), [issue #1](https://github.com/nass59/mira/issues/1)
- Scoping and ADR session with Claude Code, 2026-12-15
