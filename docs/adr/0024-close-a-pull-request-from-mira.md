# ADR-0024: Let Mira close a pull request

| Status | Date | Deciders | PRD | Supersedes |
| --- | --- | --- | --- | --- |
| Accepted | 2026-12-29 | Nassim Afrete | [PRD-0003](../prd/0003-mira-shows-what-needs-you.md) | — (amends [ADR-0023](0023-act-on-github-with-three-actions.md)) |

## Context
In Mira you can merge a pull request or ask for changes, but to say no you have to open GitHub.

ADR-0023 keeps what Mira may write to a short, closed list, and asks for an ADR before it grows. Closing is easy to undo on GitHub for your own pull requests. For the factory's it does more: the factory reads the close as "abandoned" and, on its next look at GitHub, deletes the branch.

## Decision
We will let Mira do a fourth thing on GitHub: **close an open pull request without merging it**, the factory's or your own, because it is the one answer to a pull request that still needs GitHub.

It follows ADR-0023: only on your click, through `gh`, and never in the factory's files. Mira asks you to confirm, and says what happens next. It never deletes a branch itself.

## Options considered
1. **Close, and say what the factory does next** — one call, and you know before you confirm that the factory deletes its branch.
2. **Close, and have the factory keep the branch** — undoing it is one step shorter, but it changes the factory, and leaves branches there that nobody removes.
3. **Close with a comment that says why** — a useful trace, but a second write that can fail on its own. "Ask for changes" already covers a "no" that has more to say.
4. **Leave it on GitHub** — nothing new can go wrong, but one of the three answers to a pull request leaves the app.

## Consequences
- **Positive:** every answer to a pull request, merge, change or close, is in one window.
- **Positive:** trying again does no harm, since closing a closed pull request changes nothing.
- **Negative:** a wrong click can stop a task. So Close is quieter than Merge, has no shortcut, and asks you to confirm.
- **Negative:** to undo it for a pull request of the factory, you may have to restore its branch on GitHub before you open it again.
- **Negative:** the close does not name the commit you saw, as a merge does. A commit that just arrived is closed with the rest, and is not lost.
- **Not while a change round runs:** the factory would push to a closed pull request, so Mira shows no button then.

## Revisit when
The factory stops deleting the branch, or a fifth action is wanted, which needs its own ADR. [#147](https://github.com/nass59/mira/issues/147) asks for one.

## Sources
Issue [#150](https://github.com/nass59/mira/issues/150). The factory's [ADR 0021](https://github.com/nass59/factory/blob/main/docs/adr/0021-the-gate-ends-a-delivery.md) on what a close does.
