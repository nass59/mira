# ADR-0022: Style the screens with Tailwind

| Status | Date | Deciders | PRD | Supersedes |
| --- | --- | --- | --- | --- |
| Accepted | 2026-12-28 | Nassim Afrete | [PRD-0003](../prd/0003-mira-shows-what-needs-you.md) | — (extends [ADR-0005](0005-ui-with-ui-sdk-react.md)) |

## Context
ADR-0005 chose ui-sdk, which renders no styles of its own, and did not say how to write them. Mira started with one plain CSS file, which has grown to about 1,300 lines. The next two issues, [#69](https://github.com/nass59/mira/issues/69) and [#70](https://github.com/nass59/mira/issues/70), add a lot of new UI.

`turborepo-nextjs`, the user's other project, already uses ui-sdk with Tailwind 4.

## Decision
We will style the screens with Tailwind 4 utilities, because the style then sits with the markup it belongs to, and both projects work the same way. Mira's colours are the whole theme: Tailwind's own palette is removed.

Plain CSS stays where utilities can't reach or read worse: the base, ui-sdk's parts, an agent's report, and World's drawing.

## Options considered
1. **Tailwind 4** — known to the user, and a style goes away with its markup.
2. **Keep one CSS file** — no new dependency, but names to invent and rules that outlive their markup.
3. **Tailwind with shadcn components** — ready-made parts, but Mira uses three ui-sdk components and has its own look.

## Consequences
- **Positive:** a change to a component stays in its file.
- **Negative:** long class lists, and two places to look for a style.
- **Follow-ups:** move the screens over before #69, without changing how they look.

## Revisit when
`⌘K` or the History filters need components that already exist in the `turborepo-nextjs` design system. Then reconsider shadcn.

## Sources
Issue [#73](https://github.com/nass59/mira/issues/73), session with Claude Code, 2026-12-28.
