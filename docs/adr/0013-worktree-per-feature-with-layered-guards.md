# ADR-0013: Isolate agents in a git worktree per feature with layered guards

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Superseded by [ADR-0021](0021-mira-is-a-read-only-view-of-the-factory.md) | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
Agents must write on the feature branch without touching the user's working copy, and only inside `docs/` ([ADR-0001](0001-mvp-workflow-stops-at-design-approval.md)). They must not send secrets to the model. Later, an Engineer will write code and run commands.

## Decision
We will give each feature a git worktree under Application Support, on branch `mira/<feature-id>`, guarded by four layers:

1. a permission hook refuses any write outside the worktree's `docs/`;
2. MVP roles get no bash and no git; Mira's workspace module makes every commit;
3. the same hook refuses reads of `.env*`, key files and similar secrets;
4. before committing, Mira diffs the worktree and fails the run if anything changed outside `docs/`.

## Options considered
1. **Worktree with layered guards** — cheap, native to git, never touches the user's checkout.
2. **Container or VM per run** — real isolation, but slow, needs an extra runtime, and is too heavy for agents writing Markdown.
3. **Plain checkout in the working copy** — switches branches under the user and collides with uncommitted work.

## Consequences
- **Positive:** the docs-only guardrail is enforced twice: at the tool level and before commit.
- **Negative:** a worktree is not a sandbox; protection depends on the guards.
- **Follow-ups:** remove `bash` and `git` from the MVP Architect role file.

## Revisit when
The Engineer role arrives with bash or code writes: move to containers or the Agent SDK's bash sandbox.

## Sources
- [PRD-0001: Mira MVP](../prd/0001-mira-mvp.md), [issue #1](https://github.com/nass59/mira/issues/1)
- Scoping and ADR session with Claude Code, 2026-12-15
