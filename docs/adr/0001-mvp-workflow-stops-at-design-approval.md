# ADR-0001: MVP workflow stops at design approval, agents write docs only

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Superseded by [ADR-0021](0021-mira-is-a-read-only-view-of-the-factory.md) | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
The role and team format describes four phases: definition, design, build and learn. The MVP has three roles: PM, Architect and Security reviewer. There is no Engineer to build and no Writer to hold the `doc-quality` gate.

Letting agents change code before traceability and gates work would put the riskiest capability on the least proven base.

## Decision
We will run one workflow, `feature-team-mvp`, with two phases: definition (gate `prd-approved`) and design (gate `design-approved`, requiring `security`). It ends at design approval. Agents read code but write only documents in `docs/`, because a bad run can then only produce a bad doc, which a gate catches.

## Options considered
1. **Definition and design only** — exercises both gate kinds (human, reviewer veto) and the block-and-revise loop with no risk to code.
2. **Full workflow up to a PR** — needs an Engineer role, bash access and stronger isolation before the basics are proven.
3. **Definition only** — no reviewer veto, so it doesn't test the core idea.

## Consequences
- **Positive:** workspace isolation stays simple ([ADR-0013](0013-worktree-per-feature-with-layered-guards.md)); the worst failure is a rejected doc.
- **Negative:** Mira doesn't save implementation time yet; the user implements approved designs.
- **Follow-ups:** the Writer role and the build phase are the first post-MVP features, designed with Mira itself.

## Revisit when
The MVP acceptance test passes: one real feature reaches `design-approved` through Mira with no manual file edits.

## Sources
- [PRD-0001: Mira MVP](../prd/0001-mira-mvp.md), [issue #1](https://github.com/nass59/mira/issues/1)
- Scoping and ADR session with Claude Code, 2026-12-15
