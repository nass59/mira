# ADR-0003: One branch per feature, commits by Mira, never push

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Superseded by [ADR-0021](0021-mira-is-a-read-only-view-of-the-factory.md) | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
Agents write docs into the user's repos. Writing to `main` or to the checked-out branch would mix agent output with the user's own work. Pushing would publish without consent.

## Decision
We will write each feature's docs on a branch `mira/<feature-id>`, committed by Mira under the user's git identity with a trailer naming the agent role. Mira never pushes, because nothing should leave the machine or touch the user's branch without the user.

## Options considered
1. **Branch per feature, no push** — clean working copy; the user merges and pushes when ready.
2. **Commit on the current branch** — collides with uncommitted work.
3. **Branch and auto-push** — publishes unreviewed agent output.

## Consequences
- **Positive:** git history shows which role produced each change; the user stays in control of the remote.
- **Negative:** the user merges feature branches by hand.
- **Follow-ups:** the workspace module owns all git operations; agents never run git ([ADR-0013](0013-worktree-per-feature-with-layered-guards.md)).

## Revisit when
The build phase adds PRs, which require pushing.

## Sources
- [PRD-0001: Mira MVP](../prd/0001-mira-mvp.md), [issue #1](https://github.com/nass59/mira/issues/1)
- Scoping and ADR session with Claude Code, 2026-12-15
