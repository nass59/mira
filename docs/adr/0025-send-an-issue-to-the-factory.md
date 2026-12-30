# ADR-0025: Let Mira send an issue to the factory

| Status | Date | Deciders | PRD | Supersedes |
| --- | --- | --- | --- | --- |
| Accepted | 2026-12-30 | Nassim Afrete | [PRD-0003](../prd/0003-mira-shows-what-needs-you.md) | — (amends [ADR-0023](0023-act-on-github-with-three-actions.md)) |

## Context
Mira shows what the factory takes up next, but to add an issue you open GitHub and set two labels. PRD-0003 left out starting a task, and ADR-0023 asks for an ADR before Mira may write anything new.

To choose an issue you must see the ones that are open. Mira already reads the 100 newest of each project, with their labels, but shows only those that carry both.

## Decision
We will let Mira do a fifth thing on GitHub: **add the labels `ready-for-agent` and `factory` to an open issue**, because that is how a task starts.

You do it from the project's page, which lists its open issues. It follows ADR-0023: only on your click, through `gh`, and never in the factory's files. Mira asks you to confirm, and names the issue.

It is offered only:
- in a project the factory already worked on. Elsewhere nothing reads the labels, and GitHub would create them there;
- for an issue the factory never started. Trying one again stays out, as in PRD-0003.

## Options considered
1. **A list on the project's page** — it is about one project, like the choice you make, and costs no new call to GitHub.
2. **Every open issue on Home** — one click less, but Home shows what needs you, and a backlog does not.
3. **A new screen for issues** — room for filters and search, but it rebuilds GitHub's own list.
4. **Only a field for the issue's number** — the smallest, but you need GitHub open to find the number.
5. **Leave it on GitHub** — nothing new can go wrong, but the one way to start work stays outside the app.

## Consequences
- **Positive:** you can fill Up next from the window that shows it.
- **Positive:** both labels go in one call that only adds, so other labels stay, and trying again does no harm.
- **Negative:** a wrong click spends money. You can take the labels off on GitHub until the factory starts, which may be soon.
- **Negative:** the labels say that you trust the issue, and an agent then reads its text. So Mira says who wrote it when it was not you.
- **Negative:** the factory doesn't check for a pull request that already closes the issue. Mira warns you, but only knows of yours and the factory's.
- **Negative:** beyond 100 open issues, the older ones are missing. The page says so and links to GitHub.
- **Negative:** the first task of a new project still starts on GitHub.
- **Follow-ups:** [#147](https://github.com/nass59/mira/issues/147) builds it, and updates the README and the data flow diagram, which list what Mira writes.

## Revisit when
A project uses other labels to start a task, you want to try a task again from Mira, or a sixth action is wanted, which needs its own ADR.

## Sources
Issue [#147](https://github.com/nass59/mira/issues/147), session with Claude Code, 2026-12-30. The factory's [ADR 0015](https://github.com/nass59/factory/blob/main/docs/adr/0015-trigger-and-trust.md) on who may start a task.
