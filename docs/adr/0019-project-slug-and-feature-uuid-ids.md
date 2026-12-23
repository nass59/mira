# ADR-0019: Identify projects by a slug in project.yaml, features by UUIDv7

| Status | Date | Deciders | Design doc | Supersedes |
| --- | --- | --- | --- | --- |
| Superseded by [ADR-0021](0021-mira-is-a-read-only-view-of-the-factory.md) | 2026-12-15 | Nassim Afrete | [Mira MVP](../design/mira-mvp.md) | — |

## Context
A project's id names its log folder in Application Support ([ADR-0010](0010-sqlite-event-log-in-application-support.md)) and lives in the repo's `.mira/project.yaml`. Every event carries a `featureId` forever ([ADR-0011](0011-versioned-event-envelope-with-upcasters.md)). Both ids are written once and never change.

## Decision
We will give a project a kebab-case slug of its folder name, made unique with a `-2`, `-3` suffix, and keep it in `project.yaml`. An existing `project.yaml` wins, so a repo keeps its id across machines and re-adds. A feature gets a UUIDv7, like an event. Adding a project also appends `project.added` as the first event of its log, so the binding is on record.

## Options considered
1. **Slug for projects, UUIDv7 for features** — readable folders and yaml; feature ids need no coordination and sort by time.
2. **UUIDv7 for both** — uniform, but `projects/0190f3…/` and `id: 0190f3…` in a committed file mean nothing to a reader.
3. **A per-project number for features (`F-12`)** — nice in file names, but it needs the projection to allocate it; slice 3 can add a display number next to the UUID.

## Consequences
- **Positive:** a person can find a project's log by name; re-adding a repo is idempotent.
- **Negative:** two repos with the same folder name get `name` and `name-2`; a renamed folder keeps its old slug.
- **Follow-ups:** decide in slice 3 whether `docs/prd/<feature-id>.md` uses the UUID or a display number.

## Revisit when
File names with feature UUIDs prove hard to read in slice 3, or a committed `project.yaml` id collides across a user's repos.

## Sources
Issue [#3](https://github.com/nass59/mira/issues/3), implementation session with Claude Code, 2026-12-15; tested in `apps/core/src/api.test.ts`.
