# PRD-0003: Mira shows what needs you

| Status | Author | Last updated | Extends |
| --- | --- | --- | --- |
| Approved | Nassim Afrete, with Claude | 2026-12-30 | [PRD-0002](0002-mira-is-the-factory-view.md) |

## TL;DR

Mira opens on what needs you, across all your projects, and still shows the factory in depth. It gets a bold new design, a list with the task beside it, and keyboard navigation. Trust comes first: Mira never says "all clear" unless it knows.

## Problem

Mira is built around watching the factory work, but the factory works without you. Your decisions are the part it can't do. Four things get in the way today:

- **Now is often empty.** When nothing runs, it shows three empty boxes.
- **Its answer can be wrong.** History says "PR to review" for a pull request merged two days ago. An interrupted task needs you, but Mira doesn't count it or notify you.
- **Most work is missing.** Since 20 December, at least 80 of your pull requests outside the factory closed an issue. The factory opened 11 in its main project.
- **It is slow to move around.** There is no search and no shortcut. Reading three tasks means opening and closing three pages.

Source for the counts: `gh pr list` on `turborepo-nextjs` (latest 60 pull requests), `factory` and `mira`, 2026-12-28.

## Words

[CONTEXT.md](../../CONTEXT.md) defines them. The main change: a **task** is everything the factory did for one issue, and each pass is a **try**. Until now, Mira called each try a task.

## What you see

### Home

Home replaces Now. An empty section disappears.

| Section | Holds |
| --- | --- |
| Waiting for you | Pull requests to review, failed CI, conflicts, changes requested, questions, tasks handed back or failed, interrupted tasks, and outside work ready for review |
| Snoozed | What waits for you, but not now. Folded, and each says until when |
| Running | Tasks at work, and outside work that is still a draft |
| Up next | Labelled issues that have not started |
| Recently finished | The last 10 finished tasks, whatever the day |

When nothing waits, one line says "All clear. Nothing needs you." If something is snoozed, it says "Nothing else needs you" and how many are snoozed, never "All clear".

Each row with an open pull request says how many lines it adds and removes, such as `+113 −150`, so you can pick a small one.

### A task beside its list

- Home and History show the list on the left and the chosen task on the right. The first waiting task is already open.
- One main button opens the right GitHub page, such as "Review PR #391".
- Below the factory's question, a text box sends your answer to the issue and lets the factory start it again.
- An open pull request says how many of its checks passed, such as "1/2 passed": green once all did, blue while one runs, red once one failed. It lists each one that failed or still runs by name, with a link to its log, and folds the others.
- An open pull request shows what reviewers still ask for: the reviews that ask for changes, and each unresolved comment with its file and line. People come before bots, and each links to its place on GitHub. Mira says when it can't read them.
- A pull request outside the factory shows its description above its reviews and changes, folded when it is long. Mira says when there is none, and when it can't read it.
- On a pull request that is ready, Merge asks you to confirm, then merges the commit you saw with a method the project allows. While it is not ready, as when its checks run, Merge is there but off. If something blocks it, Mira says what.
- Changes colour the code of common languages. Each file has a "Reviewed" box, which folds it and counts it, such as "3 of 12 files reviewed". The mark stays on this Mac, and goes away when a commit changes that file. GitHub's own "Viewed" box does not change.
- On a pull request of the factory that waits for you, "Ask for changes" sends your text to the factory, which starts a change round. A note you write on a line of its changes goes into that text, with its file, its line and the code.
- Beside Merge, on any open pull request, "Close pull request" asks you to confirm, and says what happens next: your own keeps its branch, and the factory abandons the task and deletes its branch. It is quieter than Merge, has no shortcut, and is not there while a change round runs.
- "Snooze" quiets anything that waits for you until tomorrow at 9:00, until Monday at 9:00, or until something changes. It leaves Waiting for you and the Dock count, but `⌘K` still finds it, and History does too if it is a task. It comes back early if what it asks of you changes. When its time is over it comes back and notifies you once. "Wake" brings it back by hand.
- A task shows all its tries on one timeline, with their total cost.
- In a narrow window, the task takes the full width, as today. World opens a task over the island, as today.
- The window first opens 1360 px wide instead of 1200, to give reports room.

### Moving around

| Key | Does |
| --- | --- |
| `⌘K` | Finds tasks and your open pull requests outside the factory, by title, issue or pull request number, plus projects and screens. It ignores the project filter, and also finds what is snoozed or in a hidden project |
| `⌘1` `⌘2` `⌘3` | Home, World, History |
| `↑` `↓` | Move through the list |
| `Enter` | Open the main GitHub link |
| `M` | Merge what is open. It opens the same confirmation as the button, so one key never merges |
| `A` | Go to the text box that answers the factory's question |
| `C` | Go to the text box that asks for changes |
| `S` | Snooze what is open, or wake it |
| `Esc` | Close the menu, or go back in a narrow window |
| `?` | Show every shortcut. A button beside Mira's name does too |

A key does nothing when its button is not there, or while you type.

History lists every task of the visible projects, and nothing from outside the factory. It also gets four filters: All, Merged, Waiting and Failed. Everything works with the mouse too.

### Outside work

- Your own open pull requests appear in Home, marked "Outside the factory". They show the title, issue, CI result, size and age.
- They have no steps or cost, so World, History and all costs leave them out. `⌘K` finds them, and opens their page in Home.
- An issue in Up next that already has one shows "Already has PR #435". The factory doesn't check for this, so it could do the same work twice.

### Projects

- A project appears if the factory worked on it, or if you own it and it had a push in the last 30 days. One with your open pull request stays.
- Each project has a page, opened from its row in the sidebar. It shows the description, languages, latest commits and README from GitHub, and from Mira what waits for you there, what its tasks cost and how many were merged, as in History. GitHub is asked for it only while the page is open. Choosing the project's name still filters the screens.
- In a project the factory already worked on, that page also lists the open issues it never started. "Send to the factory" asks you to confirm, then adds the two labels that start a task. It warns when the issue already has a pull request, and says who wrote the issue when it was not you. Once GitHub confirms, the issue is in Up next.
- You can hide a project. It leaves every screen, the Dock count and notifications, but `⌘K` still finds its tasks and your open pull requests there.
- A collapsed "Hidden" group shows how many things wait there, so nothing disappears completely.
- "Spent today" and "Tries today" still count hidden projects, because the factory's daily limit does.

### Look

- **Bold and easy to scan:** rounded panels on a nearly black canvas, solid blocks of colour, and a few big numbers. It follows the Mac's theme, and light mode has the same colours.
- **One block answers first:** at the top of Home, orange says how many things need you, and green says that nothing else does. If GitHub doesn't answer, the block loses its colour.
- **Colour means something:** orange waits for you, blue runs, green passed or merged, red failed. Each state also has its own icon. Only what waits for you gets a solid icon in the list.
- **Project colours** appear on every screen, and on every chart of costs. They are violet, teal, yellow and pink, so none looks like a state. World uses them too.
- **Motion** is short, and only when something changes. Keyboard navigation doesn't animate.
- **World keeps its design**, except for its project colours.

## Trust

- **GitHub wins.** Where the log and GitHub disagree about a pull request, every screen shows GitHub's answer.
- **"All clear" needs a GitHub answer less than 2 minutes old.** Otherwise Home says "Can't check GitHub. Last checked 14:05", and keeps the last known list.
- **Mira opens without correcting itself.** Until GitHub first answers, each screen shows its layout without a number. After 2 seconds without an answer, it shows what the logs say, and the status line says "Checking GitHub…".
- **One status line** in the sidebar covers the factory and GitHub. It turns orange after 2 minutes without an answer. Clicking it explains the problem and gives the command to copy.
- **Factory off:** if issues are queued, Up next says they won't start and gives the `factory dev` command.
- **Interrupted tasks** move to Waiting for you, count on the Dock icon and notify you once.
- **Notifications** only announce what the log or GitHub confirmed.
- **Stopped work** notifies you once too, but never counts on the Dock icon: a factory off for 10 minutes or a daily limit reached while issues are in Up next, and an agent silent for 15 minutes.
- **Closing the window hides Mira**, so notifications go on. `⌘Q` quits.
- **A screen that crashes** shows a Reload button, and the rest of Mira keeps working.
- **Core restarts** are limited to 3 per hour, instead of 3 for as long as Mira is open.

## How it works

Note that Mira only reads the factory's files. On GitHub it also sends your answer to a question or your request for changes, merges or closes a pull request, and labels an issue for the factory ([ADR-0023](../adr/0023-act-on-github-with-three-actions.md), [ADR-0024](../adr/0024-close-a-pull-request-from-mira.md), [ADR-0025](../adr/0025-send-an-issue-to-the-factory.md)). Only the Preferences box is new storage.

<img src="../images/mira-needs-you/data-flow.svg" alt="The factory runs the agents and appends events to ~/.factory, which holds one log per try and one marker per factory process. The Mira core reads those files, and reads pull requests, titles and the queue from GitHub. It never writes to the files. On GitHub it writes only your answers, your requests for changes, your merges, your closes and the labels of an issue you send to the factory, when you click. The core sends updates to the Mira window. The window remembers small preferences on this Mac: screen, project, hidden projects and window size. The window opens links to GitHub, where you act. The labels you put on an issue, on GitHub or from Mira, start tasks in the factory." width="100%">

> **Decision:** Mira may remember small preferences: the screen, the project, hidden projects, the window and list sizes, the last commit you read of each open pull request, the files you marked as reviewed there, and your snoozes. It never keeps a copy of factory or GitHub data on disk ([ADR-0021](../adr/0021-mira-is-a-read-only-view-of-the-factory.md)).

> **Risk:** hiding the window must work without custom Rust, and a click on the Dock icon must bring it back. Likelihood: low; impact: medium, since notifications depend on it. Mitigation: test it in the built app at the start of step 1.

> **Risk:** the factory's process marker doesn't name a project. Likelihood: high with several projects; impact: low. Mira says whether any factory process runs, not which project it serves.

## Steps

Each step is one or more small pull requests, and is useful alone.

1. **Trust:** everything in the Trust section, on today's screens. It includes a browser test of the main path: open Mira, pick a waiting task, open its link.
2. **Tasks and tries:** one row per issue, with its tries and total cost. "Tasks today" becomes "Tries today".
3. **New look:** a clickable [mock-up](../mockups/home/index.html) first. Once approved: the sidebar, Home, and the task beside its list.
4. **Moving around:** `⌘K`, shortcuts and History filters.
5. **Projects and outside work.**

## Not included

- Stopping or retrying a task from Mira, as in PRD-0002.
- An icon in the menu bar, and starting at login. macOS can already open any app at login.
- Steps and cost for outside work.
- Combined filters and saved views. There are 19 tasks today.
- Which project a running factory serves. That needs a change in the factory.

## Alternatives considered

| Option | Why rejected |
| --- | --- |
| Open on live tasks, as today | Watching is only useful while a task runs |
| Open on trends and costs | A weekly look, which History already gives |
| One row per try, with links between them | You still add up the cost of an issue yourself |
| A task on its own page, with next and previous | You lose sight of the list while you read |
| World's robots and crates on every screen | Drawings compete with the decisions you need to spot |
| A "since your last visit" section | Nearly everything in it is already in Waiting for you, or was done by you |
| Read Claude Code's session files for outside work | A second data source in a format nobody promises to keep |
| Choose projects by hand | A new project stays invisible until you remember to add it |
| New look before trust | Mira could still be wrong, only with a nicer design |

## Security and privacy

Nothing new leaves the Mac except `gh` calls to GitHub, which now also ask for your repositories and open pull requests, and for the README and latest commits of a project whose page you open. Mira still stores no token. Preferences stay on this Mac, and the only project data in them is project names, the numbers and commit ids of the open pull requests you read, the paths and content ids of the files you marked as reviewed, and for each snooze the issue or pull request number, its end and what it asked.

## Success

- You can say what needs you within 5 seconds of opening Mira, without checking GitHub.
- "All clear" is never shown while a factory task or one of your open pull requests waits in a visible project.
- You can go through three waiting tasks without the mouse.
- You find any past task in under 10 seconds.

## Open questions

None. The mock-up in step 3 settles the details of the design. Owner: Nassim Afrete, who approves it.

## Links

- [PRD-0002](0002-mira-is-the-factory-view.md) still holds, except where this one differs: Now becomes Home, and Mira remembers preferences.
- [ADR-0007](../adr/0007-tauri-shell-no-custom-rust.md): no custom Rust. [ADR-0021](../adr/0021-mira-is-a-read-only-view-of-the-factory.md): read-only, amended for preferences.
- Interview with Claude Code, 2026-12-28.
