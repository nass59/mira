# PRD-0001: Mira MVP

| Status | Author | Last updated | Issue |
| --- | --- | --- | --- |
| Superseded by [PRD-0002](0002-mira-is-the-factory-view.md) | Nassim Afrete, with Claude | 2026-12-15 | [#1](https://github.com/nass59/mira/issues/1) |

## Problem Statement

I use AI agents on my projects, but their work leaves no trail. When I look at a design six weeks later, I can't tell who proposed it, which alternatives were rejected, what a reviewer objected to, or why I said yes.

The reasoning lives in chat sessions that scroll away. Agents also start themselves, edit what they like, and nobody holds a veto, so I either review everything by hand or trust blindly.

I want agents to work like a small software company: clear roles, a fixed process, reviews with real power, and me deciding at a few gates. Every decision must be traceable after the fact.

## Solution

Mira is a macOS desktop app that runs a team of AI agents on my local git repos. In the MVP, the team has three roles: a PM, an Architect and a Security reviewer. They follow one workflow, which takes a feature request to an approved design.

1. I type a feature request in the app.
2. The PM writes a PRD. I approve it or send it back with a reason.
3. The Architect writes a design doc and ADRs. The Security reviewer approves or blocks them. After three block-and-revise loops, the decision escalates to me.
4. I approve the design or send it back. The workflow ends at design approval.

Agents read code but only write documents, on a feature branch, inside `docs/`. Everything that happens is an event in an append-only log. Everything that explains a decision is also committed to git, so the "why" survives the app.

Anything that needs me lands in a decision inbox. I read the documents in a built-in Markdown and Mermaid viewer, and I can question the authoring role in a chat that is anchored to the doc.

## User Stories

### Projects

1. As the user, I want to add a project by choosing a local git repo folder, so that Mira can work on code I already have.
2. As the user, I want Mira to create the project's binding file in the repo, bound to the MVP workflow, so that the team and its decisions travel with the code.
3. As the user, I want to manage several projects and switch between them, so that one app covers all my work.
4. As the user, I want a warning when a project file contains overrides the MVP ignores, so that I'm never surprised by config that silently does nothing.

### Feature requests and workflow

5. As the user, I want to request a feature with a title and a free-text description, so that I can start the workflow in seconds.
6. As the user, I want the PM to start on its own when I file a request, so that I don't have to trigger each step.
7. As the user, I want each phase to start only on its trigger event or gate, so that agents never start themselves.
8. As the user, I want several features in flight at once, in one or several projects, so that a feature waiting at a gate doesn't block others.
9. As the user, I want at most one agent run at a time per project, so that two agents never race on the same docs or branch.
10. As the user, I want runs in different projects to proceed in parallel, so that the per-project queue doesn't slow everything down.
11. As the user, I want to see each feature's current phase and gate at a glance, so that I know where everything stands.
12. As the user, I want the workflow to end at design approval, so that the MVP stays within documents and never touches code.

### Roles

13. As the user, I want the PM to turn my request into a PRD with a problem, a primary metric and non-goals, so that the design starts from a clear need.
14. As the user, I want the Architect to write a design doc and one ADR per expensive-to-reverse decision, so that every significant choice is recorded.
15. As the user, I want the Architect to read existing ADRs and code before proposing anything, so that new designs don't contradict old decisions silently.
16. As the user, I want the Security reviewer to review each design doc and approve or block it with findings, so that risky designs can't pass without a fix.
17. As the user, I want every reviewer finding to have a severity, a location and a concrete fix, so that a block is actionable.
18. As the user, I want a block to send the Architect a changes-requested event with the reasons, so that revision is automatic.
19. As the user, I want the Security reviewer to run on a different model from the Architect when possible, so that the reviewer doesn't share the author's blind spots.

### Gates and the decision inbox

20. As the user, I want an inbox that holds only the things waiting on me, so that I never miss a decision and never wade through noise.
21. As the user, I want a gate item when `prd-approved` or `design-approved` is ready, so that I decide at the moments that matter.
22. As the user, I want to approve with an optional note, or send back with a required reason, so that every decision has a recorded why.
23. As the user, I want an escalation item after three block-and-revise loops on the same gate, so that agents don't loop forever.
24. As the user, I want to override a block, send it back with guidance, or stop the feature from an escalation, each with a required reason, so that I can unstick it deliberately.
25. As the user, I want a run-failed item when an agent run fails permanently, with the error and a link to the run, so that a stuck feature is visible.
26. As the user, I want to retry a failed run or stop the feature, so that I control recovery.
27. As the user, I want a budget-stop item when a run or a feature hits its token limit, so that cost never grows silently.
28. As the user, I want to raise a limit once or stop the feature from a budget stop, so that I decide whether the work is worth more.
29. As the user, I want a macOS notification and an app badge when an inbox item arrives, so that I don't have to keep the app open in front of me.
30. As the user, I want an inbox item to show the document under review, the reviewer findings and a link to the feature timeline, so that I can decide without hunting.

### Traceability and the event log

31. As the user, I want every action recorded as an event in an append-only log, so that history can't be rewritten.
32. As the user, I want each feature's state computed from its events, so that what the app shows always matches the record.
33. As the user, I want the PRD, design doc, ADRs, reviews and my decisions with reasons committed to git, so that the reasoning survives losing the app or the machine.
34. As the user, I want agent transcripts, tool calls, token counts, errors and chat sessions kept in the local log only, so that git stays readable and secrets don't leak into history.
35. As the user, I want a timeline per feature from request to approval, so that I can replay how a decision was made.
36. As the user, I want to open any event's detail (run transcript, doc version, review findings), so that I can check the evidence behind each step.
37. As the user, I want a project-wide feed I can filter by event type, role and feature, so that I can see activity across features.
38. As the user, I want to answer "who decided this, when, why, and what was rejected" for any decision in under 2 minutes, so that traceability is real and not just stored.

### Git

39. As the user, I want agents to write on a branch per feature, so that my main branch and working copy stay clean.
40. As the user, I want Mira to commit under my name with an agent trailer, so that git history shows which role produced each change.
41. As the user, I want Mira never to push, so that nothing leaves my machine without me.
42. As the user, I want any agent write outside `docs/` or outside the feature branch refused and reported as a failed run, so that agents can't touch code even by mistake.

### Doc viewer and contextual chat

43. As the user, I want to read the project's Markdown docs with rendered Mermaid diagrams inside the app, so that I review without switching tools.
44. As the user, I want to see which version of a doc I'm reading and jump to the event that produced it, so that I know what I'm approving.
45. As the user, I want to chat with the role that authored a doc, grounded in the doc, its linked ADRs, its reviews and its event history, so that I can ask why a choice was made.
46. As the user, I want to select a passage, a table row or a diagram node and ask about it, so that my question is precise.
47. As the user, I want chat to be read-only, so that every change to a doc still goes through a gate.
48. As the user, I want chat to help me draft a send-back reason, so that a useful conversation turns into a recorded decision.

### Roles and team configuration

49. As the user, I want the three role files and the MVP team template installed in my home folder on first launch, so that Mira works out of the box.
50. As the user, I want to edit role and team files by hand and have Mira reload them, so that changing a role needs no release.
51. As the user, I want an invalid role file refused with a clear error while the last valid version stays active, so that a typo never breaks a running workflow.
52. As the user, I want a role's context docs resolved from the project first and my home folder second, so that a repo can bring its own standards.
53. As the user, I want a security checklist shipped with Mira, so that the Security reviewer applies the same bar every time.

### Cost and reliability

54. As the user, I want transient errors (rate limits, network, server errors) retried automatically up to three times, so that blips don't need me.
55. As the user, I want default limits of 200,000 tokens per run and 5 runs per feature, so that costs are bounded from day one.
56. As the user, I want a monthly token gauge per project with a notification at 80%, so that I see spending coming.
57. As the user, I want tokens and estimated dollar cost recorded per run and totalled per feature and per project, so that I know what each feature cost.
58. As the user, I want chat tokens counted in the monthly budget, so that the gauge shows real spend.

## Implementation Decisions

- **Workflow scope:** one team template, `feature-team-mvp`, with two phases. Definition: owned by the PM, ends at human gate `prd-approved`. Design: owned by the Architect, reviewed by the Security reviewer, ends at human gate `design-approved`, which requires the `security` sub-gate. The `doc-quality` gate, the Writer, and the build and learn phases are removed.
- **Engine rules:** taken from the role and team format, unchanged. A phase starts only on its trigger. A block stops the gate and emits `review.changes-requested` to the owner. A third block-and-revise loop on the same gate escalates to the user.
- **Event log:** append-only, never edited, the source of truth for workflow state. State (phase, gate status, inbox contents, budgets) is a projection of events.
- **Two durability tiers:** anything that explains a decision (requests, artifact versions, reviews, gate decisions with reasons) is also written to git in the target repo. Operational detail (run transcripts, tool calls, tokens, errors, chat) stays in the local, git-ignored log.
- **Correction to the standards:** the role and team format says the event log can be rebuilt from git. Under the two tiers, only the decision tier is rebuildable. The format doc must be updated to say so.
- **Inbox:** four item types: gate waiting, escalation, run failed, budget stop. Approve takes an optional note. Send back, override, stop and raise-limit take a required reason. Informational events never reach the inbox.
- **Notification model:** collapses the format's three levels (interrupt, inbox, silent) to two: inbox (with a macOS notification and badge) or log only. The 80% budget alert is a notification without an inbox item.
- **Git behaviour:** one branch per feature, named after the feature id. Commits are made by Mira under the user's identity with a trailer naming the agent role. No push. Agent writes are confined to `docs/` on the feature branch, and a violation fails the run.
- **Concurrency:** one run queue per project; queues in different projects run in parallel.
- **Failures:** transient errors retry three times with backoff, logged only. Permanent failures (crash, invalid output, out-of-bounds write) become run-failed items.
- **Budgets:** the role fields `max_tokens_per_run` (200,000 default) and `max_runs_per_feature` (5 default) are enforced; the project's `monthly_tokens` drives a gauge.
- **Configuration:** roles and team templates live in the user's home folder and are installed on first launch, edited by hand, and hot-reloaded. All six role validation rules from the format doc are enforced on load. Per-project `overrides` are read but ignored, with a warning.
- **Role context fixes:** the example roles reference a style guide, a design doc template and a security checklist that don't exist as separate files. Roles point to the existing documentation standards instead, and a security checklist is written as part of the MVP.
- **Doc viewer:** renders Markdown and Mermaid from the target repo's docs, with version links to the event log. Diagrams are static.
- **Contextual chat:** read-only Q&A with the doc's authoring role, optionally anchored to a selection. Chat can draft a send-back reason but never edits a doc.
- **Modules (by responsibility, not by technology):**
  - *Core API:* the commands and queries the UI calls (request feature, decide on an item, list inbox, feature timeline, project feed, doc versions, chat). The only entry point to the core.
  - *Event log:* append and read events; projections for state, inbox and budgets.
  - *Workflow engine:* turns events into the next commands (start run, open gate, escalate), following the team template.
  - *Agent runtime adapter:* runs a role against a prompt and context, enforces budgets and reports tokens; one real implementation and one scripted fake.
  - *Workspace:* the git branch per feature, the docs-only write guard, and commits with trailers.
  - *Config loader:* reads and validates roles, team templates and project files.
  - *Desktop UI:* inbox, feature timeline, project feed, doc viewer and chat, over the core API.
- **Left to ADRs (step 2):** desktop shell, agent runtime, storage, live-update transport between core and UI, and agent workspace isolation.

## Testing Decisions

- **What a good test is:** it drives the system through a public seam and asserts on external behaviour: inbox contents, feature state, files and commits in the repo, events in the log. It never asserts on internal functions, projection code or call order.
- **Seam 1, core API, headless (main seam):** full workflows run against a real event log, a real git repo in a temp folder, and a scripted fake agent runtime. It covers the happy path to `design-approved`, send-back at both gates, a security block then revision, escalation on the third loop, run failures and retries, both budget stops, per-project run serialisation, and the docs-only, branch-only write guard. No LLM calls.
- **Seam 2, config loader:** a table of role, team and project files in, and a valid config or a list of errors out. One case per validation rule, plus the warning for ignored overrides.
- **Seam 3, agent runtime adapter contract:** one suite that both the fake and the real adapter must pass (output shape, token reporting, budget cut-off, error kinds). The real adapter runs on demand only, with an API key and a tiny budget, never in CI.
- **Seam 4, UI smoke test:** one test in the running desktop app: approve and send back from the inbox. The rest of the UI is a thin layer over seam 1 and isn't tested separately.
- **Prior art:** none; the repo has no code yet. These seams set the pattern.

## Out of Scope

- The Engineer and Writer roles, and the build and learn phases.
- Any change to source code by agents; PRs; pushing to any remote.
- Importing requests from GitHub issues, or any GitHub sync.
- Role and team editors in the UI; per-project overrides.
- Animated step-through diagrams and event log replay; full-text search over transcripts; log export.
- Multiple users, sync, cloud hosting, and any platform other than macOS on Apple Silicon.

## Further Notes

- **Acceptance test:** Mira takes one real feature from request to `design-approved` on a real project, with no manual file edits outside the app. The first candidate is Mira itself: its next feature (for example, adding the Writer role) is designed with Mira.
- **Primary metric:** for any decision made through Mira, the user can answer who, when, why, and what was rejected in under 2 minutes, from the app or git alone.
- **Guardrails:** zero agent writes outside `docs/` or the feature branch; the cost of one feature from request to design approval stays under $5 (a starting point the user can adjust).
- **Constraints:** TypeScript everywhere, Turborepo monorepo, local-first, single user, macOS on an M4 Max.
- **Process:** no code is written before the PRD, the ADRs, the design doc and the issues are approved. Every decision from these sessions ends up in an ADR.

> **Decision:** each PRD is committed as Markdown in `docs/prd/` and mirrored as a GitHub issue. Recorded in an ADR during step 2.
