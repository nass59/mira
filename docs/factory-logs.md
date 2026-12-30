# The logs Mira reads

The factory writes these files, and Mira only reads them ([ADR-0021](adr/0021-mira-is-a-read-only-view-of-the-factory.md)). The schema in [`factory-log.ts`](../packages/contract/src/factory-log.ts) is the source of truth.

## Files

They are in `~/.factory`, or in the folder that `FACTORY_HOME` names.

| Path | Holds |
| --- | --- |
| `deliveries/<id>/events.jsonl` | The log of one try: one JSON event per line, oldest first. It only grows |
| `pids/<pid>` | An empty file for each factory process. The factory is on while one of these processes runs |

A try's id is a ULID or a UUIDv7: sorted by name, ids are also sorted by time.

Mira looks at the files once a second. It reads only complete lines, skips the event types it does not know, and says on screen which log has lines it can't read.

## Events

Each event has `ts`, an ISO 8601 time in UTC, and `type`. Fields marked `?` may be missing. Mira ignores any other field.

| `type` | Says | Fields |
| --- | --- | --- |
| `delivery.started` | A try starts | `project` (`owner/repo`), `ticket` (issue number, as text), `branch`, `pid?`, `caps?` (`dayUsd`, `deliveriesPerDay`), `start?` (a stage), `stages?` (each `name`, `to`) |
| `delivery.refused` | The factory did not take the issue | `project`, `ticket`, `branch`, `why?` |
| `run.started` | A step starts | `stage`, `model?`, `skills?` (names) |
| `run.activity` | The agent used a tool | `tool`, `summary` |
| `run.finished` | The step ends | `costUsd?`, `next?`, `failure?`, `summary?` (the report, in Markdown). From triage also `points?`, `pointsWhy?`, `risk?`, `riskWhy?` |
| `checks.finished` | The project's own checks ran after a step | `checks` (each `check`, `ok`) |
| `slices.created` | The issue was split into smaller ones | `tickets` (issue numbers, as text) |
| `delivery.paused` | The usage limit was hit | `until` (a time) |
| `pr.opened` | The try opened a pull request | `number`, `draft?` |
| `pr.ready` | CI passed, so the draft is ready for review | |
| `ci.rerun` | The factory ran the failed CI jobs again | |
| `ci.failed` | CI failed, and the pull request is yours | |
| `delivery.finished` | The try ends | `outcome` (`done`, `needs_info`, `handed_back`, `failed` or `stopped`), `error?` |
| `gate.decided` | The pull request was merged or closed | `decision` (`approved` or `abandoned`), `pullRequest?` (`number`) |

A log starts with `delivery.started` or `delivery.refused`: Mira shows no try without one. A try that has no end and whose `pid` no longer runs was cut short.

`start` and `stages` are the shape of the Blueprint the try runs: the stage it starts at by default, and its stages in order. Each `to` lists where a stage can go next, as `{ "stage": "review" }`, and `end` is a possible one. Logs from before 2026-12-30 have neither, so Mira guesses one Blueprint per project from the steps of those tries.

Tries with the same `branch` are about the same pull request. The first one opened it, and the others are change rounds.

## Example

```json
{"ts":"2026-12-29T10:00:00.000Z","type":"delivery.started","project":"acme/shop","ticket":"7","branch":"factory/7-a","pid":4242,"start":"implement","stages":[{"name":"implement","to":[{"stage":"pr"}]},{"name":"pr","to":[{"stage":"end"}]}]}
{"ts":"2026-12-29T10:00:01.000Z","type":"run.started","stage":"implement"}
{"ts":"2026-12-29T10:00:09.000Z","type":"run.activity","tool":"Read","summary":"src/notes.ts"}
{"ts":"2026-12-29T10:08:00.000Z","type":"run.finished","costUsd":1.2,"next":"pr","summary":"Notes are sorted by date."}
{"ts":"2026-12-29T10:08:05.000Z","type":"pr.opened","number":11}
{"ts":"2026-12-29T10:08:06.000Z","type":"delivery.finished","outcome":"done"}
```
