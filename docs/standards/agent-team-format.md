# Mira: role, team and project definition format

> **Not in use:** Mira runs no agents since [ADR-0021](../adr/0021-mira-is-a-read-only-view-of-the-factory.md).

Dec 15, 2026 · @Nassim Afrete

## Overview

The app is configured by three kinds of plain-text files: **roles** say who can do what, **team templates** say how roles work together, and **projects** bind a team to a repo. None of them contain code, so adding a role or a team never requires a release.

| File | Format | Location | Answers |
| --- | --- | --- | --- |
| Role | Markdown with YAML frontmatter | `~/.mira/roles/<id>.md` | What this agent produces, which tools it may use, which gates it can pass or block |
| Team template | YAML | `~/.mira/teams/<id>.yaml` | Which roles, which phases, which gates, in what order |
| Project | YAML | `<repo>/.mira/project.yaml` | Which repo, which team, project-specific overrides |

Design choices behind the format:

- **Role files follow the Claude Code subagent and skill layout** (frontmatter + Markdown body), so a role can also run as a subagent outside the app.
- **Roles and teams live in your home folder and are reused across projects.** The project file lives in the repo, so the team and its decisions travel with the code.
- **Agents react to events, not to chat.** A role lists the events it listens to and the artifacts it emits; the workflow engine does the routing.

## Role file format

A role is one Markdown file: the frontmatter is the contract the engine enforces, and the body is the agent's instructions. Only `id`, `name`, `mission` and `produces` are required.

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` | string | Yes | Stable identifier, kebab-case, e.g. `security-reviewer` |
| `name` | string | Yes | Display name in the UI |
| `mission` | string | Yes | One sentence; also used as the subagent description |
| `produces` | list | Yes | Artifact types this role writes: `prd`, `design-doc`, `adr`, `review`, `pr`, `readout`, `runbook` |
| `listens_to` | list | No | Events that wake the role, e.g. `design-doc.submitted` |
| `gates` | map | No | Gates this role can `approve` or `block`; a role with `block` holds a veto |
| `tools` | list | No | Tools allowed: `read`, `write`, `bash`, `git`, `github`, `web` (least privilege by default) |
| `model` | string | No | Model to run on; give reviewers a different model from authors when possible |
| `context` | list | No | Docs always loaded, e.g. the style guide or a security checklist |
| `human_review` | enum | No | `always`, `first-n`, `never`: when the human must check the output |
| `budget` | map | No | Max tokens and max runs per feature, to keep costs bounded |

Skeleton:

```markdown
---
id: <kebab-case-id>
name: <Display name>
mission: <One sentence: what this role is accountable for.>
produces: [<artifact-type>]
listens_to: [<event>]
gates:
  approve: [<gate-id>]
  block: [<gate-id>]
tools: [read, write]
model: <model-id>
context: [docs/standards/style-guide.md]
human_review: first-n
budget: { max_tokens_per_run: 200000, max_runs_per_feature: 5 }
---

# <Display name>

## Responsibilities
<What the role does, in 3–5 bullets.>

## How you work
<Inputs to read, steps, output template to follow.>

## Quality bar
<What "done" means; the checklist the output must pass.>

## Never
<Hard limits: what this role must not decide or touch.>
```

## Example roles

The starter team has four roles: two authors (PM, Architect), one editor (Writer) and one reviewer with a veto (Security). The Engineer role is your existing issue-to-PR pipeline, wrapped later.

| Role | Produces | Wakes on | Can approve | Can block |
| --- | --- | --- | --- | --- |
| PM | `prd` | `feature.requested` | — | — |
| Architect | `design-doc`, `adr` | `prd.approved`, `review.changes-requested` | — | — |
| Writer | `design-doc` (publication version) | `design-doc.drafted` | `doc-quality` | `doc-quality` |
| Security reviewer | `review` | `design-doc.submitted`, `pr.ready` | `security` | `security` |

### PM

```markdown
---
id: pm
name: Product Manager
mission: Turn a request into a PRD with a clear problem, success metric and non-goals.
produces: [prd]
listens_to: [feature.requested]
tools: [read, write, web]
context: [docs/standards/style-guide.md, docs/product/vision.md]
human_review: always
---

# Product Manager

## Responsibilities
- State the user problem with evidence before any solution.
- Define one primary metric and up to two guardrail metrics.
- List non-goals explicitly.

## Never
- Choose a technology or an architecture. That belongs to the Architect.
```

### Architect

```markdown
---
id: architect
name: Architect
mission: Design how to build the feature and record every significant decision as an ADR.
produces: [design-doc, adr]
listens_to: [prd.approved, review.changes-requested]
tools: [read, write, bash, git]
context: [docs/standards/design-doc-template.md, docs/adr/]
human_review: always
---

# Architect

## Responsibilities
- Read the PRD and existing ADRs before proposing anything.
- Describe at least two alternatives and why they lose.
- Write one ADR per decision that would be expensive to reverse.
- Draw the architecture and key flows as Mermaid diagrams.

## Never
- Contradict an accepted ADR without writing a superseding one.
```

### Writer

```markdown
---
id: writer
name: Tech Writer
mission: Turn the working design doc into a document a human understands in five minutes.
produces: [design-doc]
listens_to: [design-doc.drafted]
gates:
  approve: [doc-quality]
  block: [doc-quality]
tools: [read, write]
context: [docs/standards/style-guide.md]
human_review: first-n
---

# Tech Writer

## Responsibilities
- Apply the style guide and the layered structure (TL;DR, story, deep dive).
- Score the doc against the review gate; block it if any blocking check fails.

## Never
- Change a technical decision. Flag it to the Architect instead.
```

### Security reviewer

```markdown
---
id: security-reviewer
name: Security Reviewer
mission: Find security and privacy risks before they ship, and block what isn't acceptable.
produces: [review]
listens_to: [design-doc.submitted, pr.ready]
gates:
  approve: [security]
  block: [security]
tools: [read, git]
model: <a different model from the Architect>
context: [docs/standards/security-checklist.md]
human_review: first-n
---

# Security Reviewer

## Responsibilities
- Run a STRIDE pass on the design and list each threat with a mitigation.
- Check personal data handling against GDPR: purpose, retention, legal basis.
- On PRs: secrets, input validation, authz checks, dependency risk.

## Quality bar
- Every finding has a severity, a location and a concrete fix.
- Approving is a statement: list what you checked.

## Never
- Approve to be polite. If unsure, block with a question.
```

## Team template and workflow

A team template lists its roles and a workflow: an ordered set of phases, each ending at a gate. A gate opens only when all of its approvers have approved, no blocker has blocked, and, for human gates, you have decided.

```yaml
id: feature-team
name: Feature team (starter)
roles: [pm, architect, writer, security-reviewer, engineer]

workflow:
  - phase: definition
    owner: pm
    starts_on: feature.requested
    produces: [prd]
    gate:
      id: prd-approved
      human: true            # you decide: go / no-go

  - phase: design
    owner: architect
    starts_on: prd-approved
    produces: [design-doc, adr]
    reviews:                 # run in parallel
      - writer               # gate: doc-quality
      - security-reviewer    # gate: security
    gate:
      id: design-approved
      requires: [doc-quality, security]
      human: true

  - phase: build
    owner: engineer
    starts_on: design-approved
    produces: [pr]
    reviews: [security-reviewer]
    gate:
      id: pr-merge
      requires: [security, ci-green]
      human: true            # you merge

  - phase: learn
    owner: pm
    starts_on: pr-merge
    produces: [readout]
    gate: { id: feature-closed, human: false }

notifications:
  interrupt: [gate.waiting-on-human, gate.blocked]
  inbox: [review.completed, adr.accepted]
  silent: [artifact.updated, agent.run.finished]
```

Rules the engine enforces:

- A phase starts only when its `starts_on` event or gate fires; agents never start themselves.
- `requires` lists sub-gates that must be approved before the phase gate can open.
- A `block` from any role stops the gate and sends the owner a `review.changes-requested` event with the reasons.
- After three block-and-revise loops on the same gate, the engine escalates to you instead of looping.
- `notifications` sets the attention model: only `interrupt` events reach you right away.

## Project binding

A project file sits at the root of the repo and attaches one team template to it, with any overrides that project needs. Switching project in the app means loading another `project.yaml`, its event log and its docs.

```yaml
id: photo-portfolio
name: Photography website
repo: github.com/<you>/photo-portfolio
team: feature-team

paths:
  docs: docs/
  adr: docs/adr/
  design: docs/design/
  prd: docs/prd/

overrides:
  add_roles: [frontend-reviewer]        # extra role for this project only
  remove_roles: []
  roles:
    architect:
      context_add: [docs/adr/, docs/stack.md]
    security-reviewer:
      human_review: always              # stricter here: handles client photos
  gates:
    pr-merge:
      requires_add: [lighthouse-score]

budget:
  monthly_tokens: 20000000
  alert_at: 0.8
```

What lives where:

- **In git:** `project.yaml`, all docs, ADRs and diagrams, plus every review and gate decision with its reason. The reasoning travels with the code and survives the app ([ADR-0002](../adr/0002-two-tier-traceability.md)).
- **Outside the repo, in `~/Library/Application Support/Mira/projects/<id>/`:** the event log and the search index, so a `git clean` can't delete them ([ADR-0010](../adr/0010-sqlite-event-log-in-application-support.md)). Only the decision tier can be rebuilt from git; agent transcripts, tool calls and chat live here only.
- **In your home folder:** shared roles and team templates, reused across projects.

## Adding a new role

A new role earns its place only if it produces a distinct artifact or holds a veto that no existing role has. Otherwise, extend an existing role's context instead.

Steps:

1. **Write the mission in one sentence.** If you need two, it's probably two roles, or one role doing too much.
2. **Pick what it produces and what wakes it.** Use existing artifact types and events where possible.
3. **Decide its power:** author only, `approve`, or `block`. Give `block` sparingly; every veto slows the pipeline.
4. **Create the file** from the skeleton, in the UI ("New role") or by hand in `~/.mira/roles/`.
5. **Attach it** to a team template, or to one project through `overrides.add_roles`.
6. **Run it with `human_review: first-n`** for the first few features, then relax it once its output is reliable.

The app refuses a role file that breaks these rules:

- [ ] `id` is unique and kebab-case; `mission` is a single sentence.
- [ ] Every type in `produces` and every event in `listens_to` exists in the registry.
- [ ] Every gate in `gates` is used by at least one team template, or a warning is shown.
- [ ] A role cannot `approve` a gate on an artifact it `produces`: nobody reviews their own work.
- [ ] `tools` includes `write` or `bash` only if `produces` needs it.
- [ ] The body has the four sections: Responsibilities, How you work, Quality bar, Never.

Examples of roles worth adding later: **SRE** (production readiness gate), **Data scientist** (experiment design and readout), **Accessibility reviewer** (WCAG gate on UI PRs), **Devil's advocate** (argues against every design, approves nothing, blocks nothing, but its objections must be answered in the design doc).
