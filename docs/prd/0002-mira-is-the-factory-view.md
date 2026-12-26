# PRD-0002: Mira is the view of the factory

| Status | Author | Last updated | Replaces |
| --- | --- | --- | --- |
| Approved | Nassim Afrete, with Claude | 2026-12-23 | [PRD-0001](0001-mira-mvp.md) |

## TL;DR

Mira is one window that shows what the [factory](https://github.com/nass59/factory) is doing in every project, what it costs and what waits for you. It runs no agents and changes nothing: it reads the factory's logs and GitHub. You act on GitHub, one click away.

## Problem

The factory turns GitHub issues into pull requests, but its work is hard to see. Following it means reading one terminal log per task. Nothing shows all projects at once, or gathers what needs a decision.

[PRD-0001](0001-mira-mvp.md) planned a Mira with its own agents, queue, budgets and event log. The factory has since built these, so building them again here would create a second factory.

## What you see

| Question | Where |
| --- | --- |
| What is running, in which project, for which issue? | Now: one card per task |
| Which step is it at, and was it sent back? | The line on each card: triage, implement, review, pull request |
| What is the agent doing right now, and is it stuck? | The live row: last action and its age, highlighted after 5 minutes of silence |
| Which model and skills are used? | Under the live row |
| What does it cost? | On each card, per step in the task detail, and per day in the sidebar. History adds it up by project, step and day |
| What waits for me? | Waiting for you: pull requests, questions and tasks handed back, each with its GitHub link |
| What comes next? | Up next: labelled issues that have not started |

The [mock-up](../mockups/now/index.html) shows Now, the World and the task detail with made-up data. Open it with `open docs/mockups/now/index.html`, press Play, or drag the slider to any time of the day.

## How it works

Note that every arrow from Mira is a read or a link. The factory works the same whether Mira is open or not.

<img src="../images/mira-factory-view/data-flow.svg" alt="The factory runs the agents and appends events to one log per task in ~/.factory. The Mira core reads those events, and reads titles and the queue from GitHub. It never writes. The core sends updates to the Mira window. The window opens links to GitHub, where you act. Your labels on GitHub start tasks in the factory." width="100%">

- **Kept from today's code:** the Tauri window, the Bun core, its local server with the token checks, and live updates.
- **Removed:** the SQLite event log, the project list with its `.mira/project.yaml` files, and the feature request form. Projects come from the logs.
- **GitHub access:** the `gh` command, already signed in on this Mac. Mira stores no token.

> **Decision:** Mira reads the factory's files and computes every screen from them. It keeps no data of its own.

> **Risk:** the factory changes its log format and a screen breaks. Likelihood: medium; impact: low, since only the view is affected. Mitigation: Mira checks each event it uses, skips the ones it does not know, and says when a log can't be read.

## Added to the factory's log

The factory logs these since 24 December 2026 (nass59/factory#106). For older tasks, Mira shows them as unknown or leaves them out.

- The model of each step, and the skills it starts with.
- The cost of a step stopped halfway.
- The daily limits, for the two gauges in the sidebar. The factory counts the day over all projects, and checks it against each project's own limits.

Since 26 December 2026 (nass59/factory#114), it also logs how big and how risky triage says an issue is. The task detail shows both, each with its reason. Tasks from before show neither.

When the factory opens a pull request as a draft (nass59/factory#118), the task shows as waiting for CI and doesn't need you. Mira notifies you once CI is green and the pull request is ready.

If CI still fails after the factory reran it (nass59/factory#119), the task says CI failed, waits for you, and Mira notifies you. After a change round, it waits for CI again. A commit you push yourself changes nothing here until its CI ends.

## Steps

Each step is one pull request and is useful alone.

1. **Now:** running and finished tasks, from the logs, updated live.
2. **Waiting for you and Up next**, with titles and links from GitHub.
3. **Task detail:** every step with its result, checks, actions and cost, in rendered Markdown.
4. **A real app:** `Mira.app` in the Dock, with a notification when something needs you.
5. **History:** tasks and cost by project, day and step.
6. **World:** the factory as a tiny isometric place, where rooms are steps and crates are issues. It uses the same data as Now, so nothing before it has to change. A return belt carries what review sends back, an orange area holds what waits for you, and a truck holds what was merged in the last 24 hours.
   - **It remembers:** replay the last 24 hours, or drag back to any moment. The logs already hold every moment, so Mira still stores nothing. GitHub does not, so a past moment shows no Up next.
   - **Come closer:** enter a room to read what its agents do and said, or let the camera follow the work.
   - **What you see is true:** a crate gets a piece each time its agent writes or edits a file, up to six, and shows the result of its checks once it leaves implement. Skills are books on the bench, and each coin is $0.50. The light follows the clock.

## Not included

- Starting, stopping or retrying a task from Mira. GitHub and the `factory` command do that.
- Agents, chat and budgets in Mira.
- Other people, other machines and other systems than macOS.

## Alternatives considered

| Option | Why rejected |
| --- | --- |
| Keep PRD-0001: Mira runs its own agents | A second engine to build and maintain, for work the factory already does |
| A web page served by the factory | No Dock icon or notifications without more work, and the desktop shell already exists |
| The factory serves an API that Mira calls | It only works while the factory runs, and reading files needs no change there. Worth revisiting if the factory moves to another machine |

## Security and privacy

Logs contain commands, file paths and text from issues, so Mira shows them as text and never runs them. Nothing leaves the Mac except `gh` calls to GitHub. The committed mock-up contains no real data.

## Success

- You can say what is running, where, at which step and at what cost within 5 seconds of looking.
- An event appears in Mira within 2 seconds of being logged.
- You stop needing the terminal to follow a task.

## Decisions

> **Decided on 2026-12-24:** the World is a 2D isometric drawing, as in the mock-up, not real 3D. It needs no new library, its text stays sharp and its crates can be reached with the keyboard. 3D adds a camera to turn, which answers none of the questions above. Owner: Nassim Afrete, who approved the mock-up.

## Links

- [ADR-0021](../adr/0021-mira-is-a-read-only-view-of-the-factory.md) records the decision and lists the ADRs it supersedes. The rest still hold.
- [Issue #19](https://github.com/nass59/mira/issues/19) and its steps, #20 to #24.
