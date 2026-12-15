# ADR-0016: Draw diagrams in human-written docs as SVG, keep Mermaid for agents

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Accepted | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
The documentation standards said "Mermaid or D2". The user prefers the hand-tuned SVG diagrams already used in the `turborepo-nextjs` README, which read better than auto-laid-out Mermaid.

Mira's own agents also draw diagrams at runtime. Placing boxes by coordinates is where language models drift, overlap and fail, while Mermaid's automatic layout gets a correct graph from a list of edges.

## Decision
We will draw every diagram in docs written for this repo as an SVG file in `docs/images/<doc-slug>/`, made and checked with the repo skill `svg-diagram`, and keep Mermaid for documents Mira's agents produce, because hand-tuned SVG reads best and auto-layout is what agents can produce reliably.

## Options considered
1. **SVG for our docs, Mermaid for agents** — best-looking docs for humans; reliable output from agents; Mira's viewer renders both.
2. **SVG everywhere** — one style, but agents would need the skill and a render check on every run, and their diagrams would fail more often.
3. **Mermaid everywhere** — no new skill, but the look the user rejected.

## Consequences
- **Positive:** diagrams follow one house style, work in light and dark mode, and stay text that diffs.
- **Negative:** a change in layout means moving coordinates or redrawing; there is no source graph to regenerate from.
- **Follow-ups:** `documentation-standards.md` diagram rules updated; the design doc's six Mermaid diagrams redrawn as SVG.

## Revisit when
Editing an SVG diagram takes longer than redrawing it would in Mermaid, or Mira's agents become reliable at SVG layout.

## Sources
- [Mira MVP design doc](../design/mira-mvp.md)
- Design doc review with Claude Code, 2026-12-15
- Reference: `turborepo-nextjs` PR #233 ("the two diagrams as images instead of Mermaid")
