# Mira MVP: design doc

| Status | Author | Reviewers | Last updated | Parent |
| --- | --- | --- | --- | --- |
| Superseded by [PRD-0002](../prd/0002-mira-is-the-factory-view.md) | Nassim Afrete, with Claude | Nassim Afrete, Security | 2026-12-15 | [PRD-0001](../prd/0001-mira-mvp.md) |

## TL;DR

Mira is a Tauri app whose UI talks over HTTP and SSE to a Bun sidecar core. The core runs the workflow engine, an append-only SQLite event log, and Claude Agent SDK agents in per-feature git worktrees.
Every state is computed from events and every decision is also committed to git, so "who, when, why" is answerable from either.

## Context

AI agents already help on the user's projects, but their reasoning disappears with the chat that produced it. Six weeks later, nobody can say which alternatives were rejected, what a reviewer objected to, or why a design was approved.

Mira runs agents as a small company with roles, gates and vetoes, and records every step. The MVP proves the core loop on documents only: a request becomes an approved design through a PM, an Architect and a Security reviewer ([ADR-0001](../adr/0001-mvp-workflow-stops-at-design-approval.md)).

If we do nothing, agent work stays untraceable, and the user either re-reviews everything by hand or trusts it blindly.

## Goals and non-goals

**Goals**

- Any decision made through Mira can be explained (who, when, why, what was rejected) in under 2 minutes, from the app or from git alone.
- An inbox item is visible within 2 s of the event that creates it.
- Zero agent writes land outside `docs/` or outside the feature branch.
- One feature costs under $5 from request to design approval.

**Non-goals**

The Engineer and Writer roles, any code change by agents, pushing, PRs, GitHub sync, role editors, per-project overrides, replay and search, and anything beyond one user on macOS. Each is listed with its reason in [PRD-0001](../prd/0001-mira-mvp.md#out-of-scope).

## Proposed design

### Overview

Mira is two processes: a Tauri window for the UI, and a headless Bun core that does all the work. Note that the UI never touches git, SQLite or the agents. Everything goes through the core's HTTP API, and live updates come back over SSE.

<img src="../images/mira-mvp/architecture.svg" alt="Mira.app contains the Tauri shell, which hosts the React UI and launches the Core, a Bun sidecar. The UI sends commands to the Core over HTTP and receives events over SSE. The Core appends to and reads the SQLite event log, runs agents in per-feature worktrees, and calls the Claude API. Worktrees commit to a branch of the target repo, which is never pushed." width="100%">

The shell is the generated Tauri v2 app with official plugins only, and no custom Rust ([ADR-0007](../adr/0007-tauri-shell-no-custom-rust.md)). It launches the core, a single `bun build --compile` binary ([ADR-0008](../adr/0008-core-as-bun-sidecar-process.md)). The core prints its port and a per-launch token on stdout, and the UI uses both for every request ([ADR-0012](../adr/0012-http-and-sse-over-localhost.md)).

> **Decision:** the core is the only process with state, and every state is a projection of the event log ([ADR-0008](../adr/0008-core-as-bun-sidecar-process.md), [ADR-0011](../adr/0011-versioned-event-envelope-with-upcasters.md)).

### Code layout

The monorepo has two apps and two packages, plus two tooling packages, following the toolchain of [ADR-0006](../adr/0006-toolchain-from-turborepo-nextjs.md) (with Bun as the package manager, [ADR-0017](../adr/0017-bun-as-the-only-package-manager.md)) and the layout of [ADR-0014](../adr/0014-two-apps-two-packages.md).

| Workspace | Contains | Depends on |
| --- | --- | --- |
| `apps/desktop` | Tauri shell and the React UI built with ui-sdk ([ADR-0005](../adr/0005-ui-with-ui-sdk-react.md)) | `contract` |
| `apps/core` | HTTP and SSE server, launch, wiring of real adapters | `core`, `contract` |
| `packages/core` | Domain modules: event log, workflow engine, inbox, config loader, workspace, agent runtime adapter | `contract` |
| `packages/contract` | Zod schemas for events, commands, queries and SSE messages ([ADR-0015](../adr/0015-zod-for-schemas.md)) | — |
| `packages/lint-rules`, `packages/typescript-config` | Tooling ported from `turborepo-nextjs`: the `readable/blank-lines` rule and the strict TypeScript configs | — |

Inside `packages/core`, each module is a folder with one public entry. I/O sits behind small ports (the SQLite driver, git, the agent runtime, the clock), so test seam 1 swaps them without mocking our own code.

### Feature lifecycle

A feature moves through two phases and two human gates. Note the loop between review and design. Three blocks on the same gate send the feature to the inbox as an escalation.

<img src="../images/mira-mvp/feature-lifecycle.svg" alt="A feature goes from Requested to Writing PRD, where the PM runs, then to PRD approval, where you decide. Sent back returns to Writing PRD; approved goes to Designing, where the Architect runs, then to Security review. A block on loop 1 or 2 returns to Designing; a third block goes to Escalated, where you send it back with guidance or override the block. Security approval leads to Design approval, where you send it back to Designing or approve it, and the feature reaches Approved." width="100%">

Two exits are left out of the diagram to keep it readable. From any state, the user can stop the feature, which ends it as `Stopped`. A failed run or a budget stop pauses the feature in its current state until the user retries, raises the limit, or stops it.

### Key flows

#### Core startup

Before anything else, the window has to find the core and trust it. Look at steps 4 to 7: the port and token only travel over stdout, and the core rejects any request whose Host, Origin or token is wrong ([ADR-0012](../adr/0012-http-and-sse-over-localhost.md), [ADR-0018](../adr/0018-token-in-query-for-event-stream.md)).

<img src="../images/mira-mvp/core-startup.svg" alt="Sequence between the WebView UI, the Tauri shell and the core, a Bun process: 1 the UI asks the shell to spawn core-dev, the only command it may run; 2 the shell runs bun run main.ts with --exit-with-stdin; 3 the core binds 127.0.0.1 on a random port and makes a new token; 4 it prints MIRA_CORE_READY with the port and token on stdout; 5 the shell passes the line to the UI, which parses it with Zod; 6 the UI opens GET /events with the token; 7 the core checks Host, Origin and token, answering 403 or 401 on failure; 8 it sends event ready and the UI shows Core connected; 9 it sends a ping every 5 seconds; 10 if the core stops, the stream breaks and the UI shows Core disconnected; 11 when the app closes, the core's stdin ends and it exits." width="100%">

#### Agent run

An agent run is how every document gets written. Note that the agent never commits: the core checks the worktree and commits only if every change is inside `docs/` ([ADR-0013](../adr/0013-worktree-per-feature-with-layered-guards.md)).

<img src="../images/mira-mvp/agent-run.svg" alt="Sequence of an agent run between workflow engine, run queue, workspace, agent runtime, Claude API and event log: 1 engine appends run.queued; 2 queue prepares the worktree; 3 appends run.started; 4 runs the role; 5 agent exchanges messages and tool calls with Claude; 6 a hook checks every read and write; 7 agent returns output, tokens and cost; 8 queue checks that changes are only in docs; 9 workspace commits with a role trailer; 10 queue appends artifact.committed and run.finished; 11 new events wake the engine." width="100%">

The queue runs one run at a time per project. Transient API errors retry three times with backoff inside step 5. A guard violation, a crash or invalid output appends `run.failed` instead of steps 9 to 11, and the inbox shows it.

Before step 4, the runtime checks the run's budget (200,000 tokens per run and 5 runs per feature by default). It stops the run with `budget.stopped` when a limit is hit.

#### Gate approval

A gate approval is how a human decision enters the record. Note that the core writes the decision to git before it appends the event. A crash between the two leaves git ahead, never behind ([ADR-0002](../adr/0002-two-tier-traceability.md)).

<img src="../images/mira-mvp/gate-approval.svg" alt="Sequence of a gate approval between you, the React UI, the core API, the workspace, the event log and the workflow engine: 1 the event log streams gate.waiting and the item enters the inbox; 2 you approve or send back with a reason; 3 the UI posts decide; 4 the API checks the gate is still waiting; 5 the API appends to the decision record in git and commits; 6 appends gate.decided; 7 the item leaves the inbox; 8 the engine starts the next phase." width="100%">

The API refuses with a conflict if the gate is no longer waiting at step 4, for example after a double click. On restart, the core compares the last decision record in git with the log and appends any missing `gate.decided`.

### Data model

The event log is the only source of truth; every other table is a projection the core can drop and rebuild by replaying events. Note that projections live in the same SQLite file as the events, so one transaction appends an event and updates them together ([ADR-0010](../adr/0010-sqlite-event-log-in-application-support.md)).

<img src="../images/mira-mvp/data-model.svg" alt="EVENT (seq, id, type, version, occurredAt, actorKind, actorRole, runId, featureId, causationId, payload) is the source of truth, and each event can cause others. Projections: FEATURE groups events, passes GATEs, triggers RUNs and produces ARTIFACTs. GATEs and RUNs raise INBOX_ITEMs, and RUNs write ARTIFACTs." width="100%">

There is one such database per project, plus a small global database in `Application Support/Mira/mira.sqlite` that lists projects (id, name, repo path). Retention is forever in the MVP; see Open questions.

Projections are updated in the same transaction as the append, so the UI never sees an event without its effect. Rebuilding all projections replays events in `seq` order, in O(n) time. At an estimated 200 events per feature, 1,000 features means 200,000 events. Measured in slice 1 (issue #3) on the M4 Max with `bun:sqlite`: opening a log of 200,000 events and replaying them takes about 1.0 s, and an append about 50 µs.

The decision tier in git uses a fixed layout inside the target repo, so anyone can find the "why" without Mira.

| Path | Written when |
| --- | --- |
| `docs/prd/<feature-id>.md` | The PM commits a PRD version |
| `docs/design/<feature-id>.md` | The Architect commits a design version |
| `docs/adr/NNNN-<slug>.md` | The Architect commits an ADR |
| `docs/reviews/<feature-id>/<gate>-<n>.md` | The Security reviewer approves or blocks |
| `docs/decisions/<feature-id>.md` | The user decides at a gate or an escalation (append-only, one entry per decision) |

### APIs and contracts

All requests and responses are Zod schemas in `packages/contract`, shared by the UI and the core ([ADR-0015](../adr/0015-zod-for-schemas.md)). Every request carries the launch token and passes the Host and Origin checks ([ADR-0012](../adr/0012-http-and-sse-over-localhost.md)).

| Kind | Name | Purpose |
| --- | --- | --- |
| Command | `addProject` | Register a local repo and write `.mira/project.yaml` |
| Command | `requestFeature` | Start a feature from a title and description |
| Command | `decide` | Resolve an inbox item: approve, send back, override, stop, retry, raise limit |
| Command | `askDoc` | Ask the authoring role about a doc or a selection; streams the reply |
| Query | `listInbox`, `listFeatures` | Current projections |
| Query | `featureTimeline`, `projectFeed` | Events, filtered by feature, type or role |
| Query | `docVersions` | Versions of a doc with their producing event |
| Stream | `GET /projects/:id/events` (SSE) | Every new event of one project; resumes from `Last-Event-ID` = `seq` ([ADR-0020](../adr/0020-one-event-stream-per-project.md)) |
| Stream | `GET /events` (SSE) | Core liveness for the status in the window |

Event types follow the envelope of [ADR-0011](../adr/0011-versioned-event-envelope-with-upcasters.md). The MVP needs these:

| Group | Types |
| --- | --- |
| Project | `project.added` (the first event of every log, [ADR-0019](../adr/0019-project-slug-and-feature-uuid-ids.md)) |
| Feature | `feature.requested`, `feature.stopped`, `feature.completed` |
| Run | `run.queued`, `run.started`, `run.finished`, `run.failed`, `budget.stopped` |
| Artifact | `artifact.committed` (PRD, design doc, ADR, review) |
| Review | `review.approved`, `review.changes-requested` |
| Gate | `gate.waiting`, `gate.decided`, `gate.escalated` |
| Chat | `chat.asked`, `chat.answered` (local tier only) |
| Config | `config.loaded`, `config.rejected` |

Role files keep the format of [agent-team-format.md](../standards/agent-team-format.md). The engine maps a role's `listens_to` names (such as `prd.approved`) to `gate.decided` events for that gate.

## Alternatives considered

The choice at the level of this doc is how to hold the state of features and agents. Each component choice has its own rejected options in its ADR.

| Option | Pros | Cons | Why rejected |
| --- | --- | --- | --- |
| **Event log with projections (chosen)** | Full history by construction; state can be rebuilt; SSE resume falls out of `seq` | Upcasters and projections to maintain | — |
| CRUD tables, no event log | Simplest to build and query | History is whatever we remember to log; the "why" is lost on update | Traceability is the product, so it can't be an afterthought |
| LangGraph.js checkpoints | Ready-made agent graphs with saved state | Checkpoints store graph state, not human decisions or reasons; a second workflow model next to the team template | The team template already is the graph, and checkpoints don't answer "why" |

## Cross-cutting concerns

- **Security:** the local port is bound to `127.0.0.1`, token-protected and checked for Host and Origin ([ADR-0012](../adr/0012-http-and-sse-over-localhost.md)). Agents work in a worktree with four guards: docs-only writes, no bash or git, no secret reads, and a diff check before commit ([ADR-0013](../adr/0013-worktree-per-feature-with-layered-guards.md)). The API key lives in the macOS Keychain ([ADR-0009](../adr/0009-claude-agent-sdk-with-api-key.md)).
- **Privacy:** repo content and docs are sent to the Claude API; nothing else leaves the machine, and Mira has no telemetry. The only personal data is the user's git identity, used for commits. No GDPR basis is needed for a single local user.
- **Reliability:** SQLite in WAL mode keeps events across crashes. On restart, a run with `run.started` but no end gets `run.failed` with reason "interrupted", which reaches the inbox. If the core exits, the shell relaunches it up to three times, then shows an error. A failed run's worktree is reset to its last commit before a retry.
- **Observability:** the event log is the audit trail. The core also writes a rotating text log under `Application Support/Mira/logs` for crashes and stack traces.
- **Cost:** budgets cap spend at 200,000 tokens per run and 5 runs per feature. A feature uses an estimated 5 runs (PM, Architect, Security, plus one revision loop) at 50,000 to 150,000 tokens each. The real dollar cost comes from the cost the Agent SDK reports per run, and slice 4 measures it against the $5 guardrail.

> **Risk:** prompt injection from repo content. A file in the target repo can instruct an agent to write elsewhere or leak data. Likelihood: medium; impact: high. Mitigation: guards are enforced in code, not in prompts, and writes outside `docs/` fail the run. The PM's web tool is still an exit path for data; see Open questions.

> **Risk:** the two SQLite drivers (Bun in production, Node in tests) behave differently. Likelihood: low; impact: medium. It happened once in slice 1: on no row, `get()` returns `null` in Bun and `undefined` in Node. Mitigation: shared SQL with no driver-specific features, a driver port without `get()`, a seam-1 test that runs the core under Bun, plus one smoke test on the compiled sidecar ([ADR-0010](../adr/0010-sqlite-event-log-in-application-support.md)).

> **Risk:** a crash between the git commit and the event append. Likelihood: low; impact: medium. Mitigation: git is written first and the core reconciles on restart (see the gate approval flow).

## Rollout plan

The MVP ships as vertical slices, each usable on its own and each behind the step-4 issue for that slice. Note that agents only arrive in slice 3: slices 1 and 2 prove the log and the inbox with scripted events.

<img src="../images/mira-mvp/rollout.svg" alt="Seven slices in order: 1 event log and decision inbox, no agents; 2 config loader for roles and team; 3 first agent, the PM, in a worktree with guards; 4 design phase with Architect, security loop and cost measured; 5 doc viewer and read-only chat; 6 failures and budgets; 7 packaging and dogfooding on Mira." width="100%">

There are no users to migrate, so there are no feature flags. Rollback means installing the previous build. An older build can't read event versions added later, so rollback is safe only before the first event with a new version.

## Success metrics

- **Primary:** for any decision made through Mira, the user answers who, when, why and what was rejected in under 2 minutes. Measured by hand on 5 decisions after the dogfood feature.
- **Guardrail:** zero agent writes outside `docs/` or the feature branch, counted as `run.failed` events with reason "guard" plus any manual finding.
- **Guardrail:** cost per feature under $5, from the cost totals the app shows per feature.
- **Acceptance:** Mira takes its own next feature from request to `design-approved` with no manual file edits.

## Open questions

> **Open question:** should the PM keep the web tool, given it is a path for repo data to leave the machine? Owner: Nassim Afrete (Security), needed by slice 3.

> **Open question:** how long should the local tier (transcripts, chat) be kept? Owner: Nassim Afrete, needed by slice 6.

> **Open question:** does a feature fit in $5 with Opus as author? Owner: Nassim Afrete, measured in slice 4; if not, the Architect moves to Sonnet.

## Decision log

| Date | Decision | ADR | Decided by |
| --- | --- | --- | --- |
| 2026-12-15 | MVP workflow stops at design approval; agents write docs only | [ADR-0001](../adr/0001-mvp-workflow-stops-at-design-approval.md) | Nassim Afrete |
| 2026-12-15 | Decision trail in git, operational detail local | [ADR-0002](../adr/0002-two-tier-traceability.md) | Nassim Afrete |
| 2026-12-15 | One branch per feature, never push | [ADR-0003](../adr/0003-branch-per-feature-no-push.md) | Nassim Afrete |
| 2026-12-15 | PRDs in `docs/prd/`, mirrored as issues | [ADR-0004](../adr/0004-prds-in-docs-mirrored-to-issues.md) | Nassim Afrete |
| 2026-12-15 | UI with ui-sdk for React | [ADR-0005](../adr/0005-ui-with-ui-sdk-react.md) | Nassim Afrete |
| 2026-12-15 | Toolchain from `turborepo-nextjs` | [ADR-0006](../adr/0006-toolchain-from-turborepo-nextjs.md) | Nassim Afrete |
| 2026-12-15 | Tauri v2 shell, no custom Rust | [ADR-0007](../adr/0007-tauri-shell-no-custom-rust.md) | Nassim Afrete |
| 2026-12-15 | Core as a Bun sidecar | [ADR-0008](../adr/0008-core-as-bun-sidecar-process.md) | Nassim Afrete |
| 2026-12-15 | Claude Agent SDK with an API key | [ADR-0009](../adr/0009-claude-agent-sdk-with-api-key.md) | Nassim Afrete |
| 2026-12-15 | SQLite event log in Application Support | [ADR-0010](../adr/0010-sqlite-event-log-in-application-support.md) | Nassim Afrete |
| 2026-12-15 | Versioned event envelope with upcasters | [ADR-0011](../adr/0011-versioned-event-envelope-with-upcasters.md) | Nassim Afrete |
| 2026-12-15 | HTTP and SSE on localhost | [ADR-0012](../adr/0012-http-and-sse-over-localhost.md) | Nassim Afrete |
| 2026-12-15 | Worktree per feature with layered guards | [ADR-0013](../adr/0013-worktree-per-feature-with-layered-guards.md) | Nassim Afrete |
| 2026-12-15 | Two apps and two packages | [ADR-0014](../adr/0014-two-apps-two-packages.md) | Nassim Afrete |
| 2026-12-15 | Zod for events and API schemas | [ADR-0015](../adr/0015-zod-for-schemas.md) | Nassim Afrete |
| 2026-12-15 | SVG diagrams for our docs, Mermaid for agents | [ADR-0016](../adr/0016-svg-diagrams-for-human-docs.md) | Nassim Afrete |
| 2026-12-15 | Bun as the only package manager (replaces pnpm from ADR-0006) | [ADR-0017](../adr/0017-bun-as-the-only-package-manager.md) | Nassim Afrete |
| 2026-12-15 | Core token accepted in the query for the event stream | [ADR-0018](../adr/0018-token-in-query-for-event-stream.md) | Nassim Afrete |
| 2026-12-15 | Projects identified by a slug in `project.yaml`, features by UUIDv7 | [ADR-0019](../adr/0019-project-slug-and-feature-uuid-ids.md) | Nassim Afrete |
| 2026-12-15 | One event stream per project; the UI refetches on each event | [ADR-0020](../adr/0020-one-event-stream-per-project.md) | Nassim Afrete |

## Links

- [PRD-0001: Mira MVP](../prd/0001-mira-mvp.md) and [issue #1](https://github.com/nass59/mira/issues/1)
- [Documentation standards](../standards/documentation-standards.md)
- [Role, team and project format](../standards/agent-team-format.md)
- ADRs: [docs/adr/](../adr/)
