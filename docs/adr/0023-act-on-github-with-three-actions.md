# ADR-0023: Let Mira write to GitHub, for three actions only

| Status | Date | Deciders | PRD | Supersedes |
| --- | --- | --- | --- | --- |
| Accepted | 2026-12-28 | Nassim Afrete | [PRD-0003](../prd/0003-mira-shows-what-needs-you.md) | — (amends [ADR-0021](0021-mira-is-a-read-only-view-of-the-factory.md)) |

## Context
Mira shows what waits for you, then sends you to GitHub for every decision. Answering one question there takes a comment and several label changes.

ADR-0021 made Mira read-only, so that a broken Mira loses nothing. Writing to GitHub gives up part of that safety, so the list of what Mira may write must be short and closed.

## Decision
We will let Mira do three things on GitHub, because they are the decisions the factory waits for:

1. **Answer a question:** comment on the issue, then change its labels so that the factory starts it again.
2. **Merge a pull request**, within the project's own rules.
3. **Ask for changes:** comment `/factory revise` with your text on a pull request of the factory.

Each one follows your click on a button that names it, never a timer or an agent. Mira still never writes to the factory's files, and still acts through `gh`, without a token of its own.

## Options considered
1. **Three named actions** — covers the decisions the factory waits for, and each one can be tested whole.
2. **Stay read-only** — the safest, but every decision leaves the app.
3. **Any GitHub action** — nothing left to open GitHub for, but it rebuilds GitHub and has no clear limit.
4. **Tell the factory instead of GitHub** — it has no API, and the decision would leave no trace on the issue.

There is no Approve action. The factory opens pull requests in your name, and GitHub does not let you approve your own.

## Consequences
- **Positive:** you can go from a notification to a decision in one window, and GitHub keeps the record.
- **Negative:** a bug in Mira can now post a wrong comment or merge too early. A merge names the commit you saw, so GitHub refuses it if there is a newer one.
- **Negative:** GitHub lets an admin's call pass a project's rules without a word. Mira checks them itself just before it merges, and refuses in any state it does not know. A rule that starts to block in the second between is missed.
- **Negative:** an answer takes several calls, which can fail halfway. The labels that start the factory go last, so it never starts without your answer.
- **Needs the factory to read comments:** triage reads those of the accounts it trusts since [factory#163](https://github.com/nass59/factory/issues/163). Before that, it would miss an answer and ask again.
- **Follow-ups:** one issue per action, from [#107](https://github.com/nass59/mira/issues/107). The first one also updates the README, which says that Mira changes nothing.
- **Amended on 2026-12-29 by [ADR-0024](0024-close-a-pull-request-from-mira.md):** a fourth action, closing a pull request without merging it.
- **Amended on 2026-12-30 by [ADR-0025](0025-send-an-issue-to-the-factory.md):** a fifth action, sending an issue to the factory.

## Revisit when
Another action is wanted, which needs its own ADR, or the factory serves an API that takes decisions.

## Sources
Issue [#107](https://github.com/nass59/mira/issues/107), session with Claude Code, 2026-12-28.
