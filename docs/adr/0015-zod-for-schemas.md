# ADR-0015: Use Zod for event payloads and the API contract

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Accepted | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
Event payloads are validated on write and on read ([ADR-0011](0011-versioned-event-envelope-with-upcasters.md)). Commands, queries and SSE messages cross a process boundary between the UI and the core. Role and project files are parsed from YAML. All of these are trust boundaries that must fail loudly.

## Decision
We will define every schema with Zod in `packages/contract`, and derive TypeScript types from them, because it is the most widely used option and the Claude Agent SDK already uses it for tool definitions.

## Options considered
1. **Zod** — widest ecosystem, already a dependency of the Agent SDK, one library for all boundaries.
2. **Valibot** — smaller bundles, but a second schema library next to the SDK's Zod.
3. **ArkType** — fast and concise, but a smaller ecosystem and a type-string syntax that is harder to read.

## Consequences
- **Positive:** one schema per boundary, shared by the UI and the core.
- **Negative:** larger UI bundle than Valibot; irrelevant for a local desktop app.
- **Follow-ups:** none.

## Revisit when
Schema validation shows up in a profile of event replay or the UI.

## Sources
- [Mira MVP design doc](../design/mira-mvp.md)
- Design doc outline review with Claude Code, 2026-12-15
