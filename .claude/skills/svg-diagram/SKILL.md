---
name: svg-diagram
description: Draw diagrams for this repo's human-written docs (design docs, ADRs, READMEs, PRDs) as hand-tuned SVG files in the house style, readable in light and dark mode, and check them by rendering both themes. Use whenever a doc in this repo needs an architecture, flow, sequence, lifecycle, data model or rollout diagram, or when an existing diagram in docs/images/ must change. Not for diagrams Mira's own agents produce at runtime: those stay Mermaid (ADR-0016).
---

# SVG diagrams for Mira's docs

A diagram makes one idea obvious at a glance. If it needs a paragraph of explanation, split it or simplify it. The rules come from `docs/standards/documentation-standards.md`; this skill adds the house style and the check.

## Where files go

- One folder per doc: `docs/images/<doc-slug>/<diagram>.svg`, e.g. `docs/images/mira-mvp/agent-run.svg`.
- Embed it in Markdown with an `<img>` and full alt text, then one sentence in the text saying what to look at:

```html
<img src="../images/mira-mvp/agent-run.svg" alt="Sequence of an agent run: 1 … 2 … 3 …" width="100%">
```

The alt text describes the whole diagram in words (every box and every arrow), so screen readers, `grep` and agents reading the Markdown get the same content.

## Pick the shape

| Content | Layout |
| --- | --- |
| Who talks to whom | Boxes in dashed groups (process or folder boundaries), arrows with verbs |
| A flow over time | Sequence: actors on top, dashed lifelines, numbered messages top to bottom |
| Lifecycle of an entity | States as boxes, transitions as arrows; back edges curve around, never through boxes |
| Data model | Entity cards with a header and `field … type` rows; solid border = source of truth, dashed = derived |
| Rollout or slices | Cards left to right, with bars underneath naming the phases |

## House style

All of it lives in `scripts/svglib.py` (`STYLE`). Don't restyle per diagram.

- **Theme:** CSS variables on `:root` with a `prefers-color-scheme: dark` override, from GitHub's Primer palette. Never hard-code a fill or stroke color on an element: use the classes (`box`, `group`, `line`, `label`, `s-<color>`, `f-<color>`).
- **Card:** `rx="16"` background, title 22 px bold at (40, 52), subtitle 13.5 px at (40, 76). The subtitle states the point of the diagram in one sentence.
- **Boxes:** `rx="10"`, 1.5 px border. Names 15 px semibold, monospace for code names (packages, files, tables), sans for concepts. Notes 12.5 px, muted.
- **Accent colors mean something**, and a footer line says what: e.g. blue = Mira process, green = UI or success, amber = local data or waiting on you, purple = outside Mira or reviewer, red = a guard or a block. A colored box also gets a 3 px accent bar on its left edge, so color is never the only signal.
- **Arrows:** 1.6 px, arrowhead marker of the same color. Dashed = asynchronous or a reply. Every arrow carries a verb label (12 px), placed in empty space, never across a box or another label.
- **Size:** width about 1220 px, so text stays readable when GitHub scales it to its column. At most about 12 boxes; bigger means split or zoom out.
- **Text is `<text>`**, never converted to paths, so it stays searchable and diffable. Escape `<`, `>` and `&`.

## How to draw one

1. Write a throwaway Python script in the scratchpad that imports `scripts/svglib.py` (`Svg`, `sequence`) and lays the diagram out on a grid of 8 or 10 px. Keep the script out of the repo: the committed SVG is the source.
2. Save the SVG to `docs/images/<doc-slug>/`.
3. Render both themes and look at both PNGs:

```bash
.claude/skills/svg-diagram/scripts/render.sh docs/images/<doc-slug>/<diagram>.svg <scratch-dir>
```

The script validates the XML with `xmllint`, then screenshots light and dark with headless Chrome. Open both images and check: no text overlaps a line, a box edge or other text; every arrowhead touches its target; both themes have enough contrast.

4. Fix and re-render until both are clean. Never claim a diagram is correct without looking at the renders.

## Editing an existing diagram

Small changes (a label, a box moved a few pixels) are edited directly in the SVG. A change to the shape of the diagram is redrawn with a new throwaway script. Either way, re-render both themes before committing.
