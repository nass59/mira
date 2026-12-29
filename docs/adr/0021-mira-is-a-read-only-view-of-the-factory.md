# ADR-0021: Mira is a read-only view of the factory

| Status | Date | Deciders | PRD | Supersedes |
| --- | --- | --- | --- | --- |
| Accepted | 2026-12-23 | Nassim Afrete | [PRD-0002](../prd/0002-mira-is-the-factory-view.md) | ADR-0001, 0002, 0003, 0009, 0010, 0011, 0013, 0019, 0020 |

## Context
Mira was planned with its own agents, queue, budgets and event log. The [factory](https://github.com/nass59/factory) has since built all of these. What is missing is a place to see its work.

The factory appends events to one file per try, `~/.factory/deliveries/<id>/events.jsonl`. It serves no API, and it is not always running.

## Decision
We will compute every screen from the factory's files, and later from GitHub, and never write to either. The core reads the files, `GET /tries` returns all tries, `GET /tries/<id>` the reports and actions of one, and `GET /events` says when to fetch them again.

## Options considered
1. **Read the files** — works while the factory is stopped, and needs no change there.
2. **An API served by the factory** — a cleaner contract, but nothing to show while it is stopped.
3. **Copy the events into Mira's own database** — fast queries over years of tasks, but a second copy to keep right.

## Consequences
- **Positive:** no state, no migration and no risk for the factory. A broken Mira loses nothing.
- **Negative:** Mira depends on the factory's event format. It checks each event it uses, skips unknown types and reports lines it can't read.
- **Amended on 2026-12-28 by [PRD-0003](../prd/0003-mira-shows-what-needs-you.md):** "no state" means no copy of factory or GitHub data on disk. Mira may remember small preferences, such as the last screen, hidden projects and the window size. Losing them loses nothing else.
- **Amended on 2026-12-28 by [ADR-0023](0023-act-on-github-with-three-actions.md):** Mira may write to GitHub for three actions, and a fourth since [ADR-0024](0024-close-a-pull-request-from-mira.md), each on your click. It still never writes to the factory's files.
- **Amended on 2026-12-29 for [#113](https://github.com/nass59/mira/issues/113):** Mira also remembers reading marks: for each open pull request, the id of the last commit you read, and nothing of its content. Losing one only shows the whole diff again. It is forgotten once the pull request is merged or closed.
- **Amended on 2026-12-29 for [#104](https://github.com/nass59/mira/issues/104):** Mira also remembers snoozes: for each, the key of the task or pull request, when it ends, and what it asked, as a try's id and its state. Losing one only makes it wait for you again. It is forgotten once it ends.
- **Amended on 2026-12-29 for [#133](https://github.com/nass59/mira/issues/133):** Mira also remembers the files you marked as reviewed: for each, the pull request, the path, and Git's id of its content, but not the content. Losing one only shows the file as not reviewed. It no longer counts once a commit changes the file, and is forgotten once the pull request is merged or closed.
- **How changes are noticed:** the core looks at each file's size once a second while a window is open. This also catches a factory process that died, which writes no event.

## Revisit when
There are thousands of tasks, the factory runs on another machine, or two screens need data the files don't hold.

## Sources
Issue [#20](https://github.com/nass59/mira/issues/20), session with Claude Code, 2026-12-23; tested in `apps/core/src/tries.test.ts`.
