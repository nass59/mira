# ADR-0009: Run agents on the Claude Agent SDK with a Console API key

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Superseded by [ADR-0021](0021-mira-is-a-read-only-view-of-the-factory.md) | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
Roles need an agent loop with file tools, a way to block writes outside `docs/`, token and dollar cost per run, and turn limits. The role file format already follows the Claude Code subagent layout.

## Decision
We will run roles on the Claude Agent SDK behind the runtime adapter (test seam 3), authenticated with a Console API key stored in the macOS Keychain. It provides the loop, tools, permission hooks and cost reporting the MVP needs.

## Options considered
1. **Claude Agent SDK** — built-in tools, permission hooks, cost per run, and it matches the role format.
2. **Vercel AI SDK** — multi-vendor, but tools, guards, loop limits and cost tracking are ours to build.
3. **Custom loop on the Anthropic API** — most control, most work, no MVP gain.

For access, a Claude subscription was rejected. It hides the real per-token cost, which the $5-per-feature guardrail needs, and Anthropic's terms restrict claude.ai login in third-party apps.

## Consequences
- **Positive:** less plumbing, and the write guard is enforced at the tool level.
- **Negative:** Claude models only, so "reviewer on a different model" means a different Claude model. Defaults: Opus for PM and Architect, Sonnet for the Security reviewer.
- **Follow-ups:** the SDK spawns Claude Code as a child process, which isolation must cover ([ADR-0013](0013-worktree-per-feature-with-layered-guards.md)).

## Revisit when
A reviewer from another vendor is wanted (add a second adapter), or the SDK can't enforce a needed guard.

## Sources
- [PRD-0001: Mira MVP](../prd/0001-mira-mvp.md), [issue #1](https://github.com/nass59/mira/issues/1)
- Scoping and ADR session with Claude Code, 2026-12-15
