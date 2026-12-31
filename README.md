<div align="center">

<img src="apps/desktop/src-tauri/icons/icon.svg" alt="" width="128" height="128">

# Mira

**See what your agents are building, what it costs, and what needs you.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/home-dark.png">
  <img src="docs/images/readme/home-light.png" alt="Mira's Home screen. An orange block says that 4 things need you. Below it are a pull request to review, a question to answer, a pull request whose CI failed and one opened outside the factory. Beside the list, the first task shows its last report, every step it went through, its cost and its risk." width="100%">
</picture>

</div>

Mira is a Mac app for people who let agents work on their GitHub issues. It shows every project in one window, and takes you to the right page on GitHub when a decision is yours.

> [!IMPORTANT]
> Mira is the view of the **factory**, a separate system that runs the agents. The factory is private for now. Without it, Mira shows only [what it finds on GitHub](#without-the-factory).

## Why Mira exists

The factory turns GitHub issues into pull requests without you. What it can't do is decide: review a pull request, answer a question, or take over a task that failed.

Those moments were spread over terminal logs and GitHub pages, one project at a time. Mira gathers them, and follows one rule: it never says "All clear" unless GitHub just confirmed it.

## The three screens

### Home: what needs you

Home, pictured above, starts with what waits for you, the oldest first. Each open pull request shows how many lines it adds and removes, so you can pick a quick one. Below are what is running, what comes next and what just finished. Choose a task to read its reports, which of its checks failed, what reviewers ask for, what its pull request changes, with more of each file when you ask and a box to mark it as reviewed, its steps and its cost, then open its pull request or issue with one button. When the factory asks a question, you can answer it there. You can also merge a pull request that is ready, ask the factory to change it, with notes on the lines you mean, or close it. If the pull request has a preview, a second button opens it.

Your own pull requests are there too, marked "Outside the factory", each with its description.

### World: the factory at work

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/world-dark.png">
  <img src="docs/images/readme/world-light.png" alt="Mira's World screen: a dark floor with one steel machine for each project. Robots stand at stations named Triage, Implement, Review and Pull request, along a belt. Crates with issue numbers wait at the start, sit at a station that glows blue, or wait for you in an orange tray, and drones bring and take them. Under the picture, a track replays the last 24 hours, and the same tasks are in rows." width="100%">
</picture>

Each project has a machine, with a station for each step of its own Blueprint, and each crate is an issue. Choose a machine or a station to look closer, open a crate's task, or replay the last 24 hours.

### History: what was done, what it cost, and if it gets better

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/history-dark.png">
  <img src="docs/images/readme/history-light.png" alt="Mira's History screen. Tasks are listed by day, with filters for merged, waiting and failed ones. Beside them, a chart shows the cost of each of the last 14 days by project, and a bar divides it by step." width="100%">
</picture>

Every task is here, by day. The costs of the last 14 days are split by project and by step.

Results say if the factory gets better: what a merged task costs, how many were merged in one try, how often it asked you or work was sent back, and how long you took to decide. Each number is compared with the 14 days before, and opens the list of its tasks.

## How it works with the factory

The factory works the same whether Mira is open or not. Mira never writes to its files. You act on GitHub, or from Mira, which does five things there for you: answer a question, ask for changes, merge a pull request, close one, and send an issue to the factory.

<img src="docs/images/mira-needs-you/data-flow.svg" alt="The factory runs the agents and appends events to ~/.factory, which holds one log per try and one marker per factory process. The Mira core reads those files, and reads pull requests, titles and the queue from GitHub. It never writes to the files. On GitHub it writes only your answers, your requests for changes, your merges, your closes and the labels of an issue you send to the factory, when you click. The core sends updates to the Mira window. The window remembers small preferences on this Mac: screen, project, hidden projects and window size. The window opens links to GitHub, where you act. The labels you put on an issue, on GitHub or from Mira, start tasks in the factory." width="100%">

1. You put the labels `factory` and `ready-for-agent` on an issue, on GitHub or with "Send to the factory" on the project's page. It appears in Up next.
2. The factory picks it up, and Mira shows each step as it happens.
3. When the task needs you, Mira sends a notification and counts it on its Dock icon. Click the notification to open the task.

Mira also notifies you when work stops: the factory has been off for 10 minutes or the day's limit is reached while issues are in Up next, or an agent has been silent for 15 minutes. These don't count on the Dock icon.

### Without the factory

Mira still opens, and shows what GitHub knows:

- your open pull requests, with their CI result
- the projects you own that had a push in the last 30 days, or have your open pull request
- issues with the two labels above, in Up next, though nothing starts them

World has no work to show, and History stays empty. They need [the factory's logs](docs/factory-logs.md).

## Install

There is no download yet: you build Mira on your Mac. You need:

- macOS with the Xcode Command Line Tools
- [Bun](https://bun.sh) 1.4 or later
- [Rust](https://rustup.rs) 1.94 or later
- the [GitHub CLI](https://cli.github.com), signed in: check with `gh auth status`

```sh
git clone https://github.com/nass59/mira.git
cd mira
bun install
bun run build:app
open apps/desktop/src-tauri/target/release/bundle/macos/Mira.app
```

To keep it, move `Mira.app` to your Applications folder. Mira finds your projects in the factory's logs and on GitHub. If it can show nothing, a setup check opens with the command that fixes it. To open it at any time, click the factory's status at the bottom left.

Closing the window hides Mira, so notifications go on. <kbd>⌘</kbd><kbd>Q</kbd> quits. Each project shows the icon it has in its repository, such as `icon.svg` or `public/favicon.ico`, or else its first letter. The page icon beside a project's name shows what it is, what it cost lately and what waits for you there. If the factory already worked on it, the page also lists the open issues it never started, and you can send one to it. To stop following a project, hide it with the eye next to that icon.

## Shortcuts

| Key | Does |
| --- | --- |
| <kbd>⌘</kbd><kbd>K</kbd> | Find a task, pull request, project or screen |
| <kbd>⌘</kbd><kbd>1</kbd> <kbd>⌘</kbd><kbd>2</kbd> <kbd>⌘</kbd><kbd>3</kbd> | Go to Home, World or History |
| <kbd>↑</kbd> <kbd>↓</kbd> | Move through the list |
| <kbd>Enter</kbd> | Open the task's main link on GitHub |
| <kbd>M</kbd> | Merge what is open, once you confirm |
| <kbd>A</kbd> | Answer the factory's question |
| <kbd>C</kbd> | Ask for changes |
| <kbd>S</kbd> | Snooze what is open, or wake it |
| <kbd>Esc</kbd> | Close what is open, or go back to the list in a narrow window |
| <kbd>⌘</kbd><kbd>+</kbd> <kbd>⌘</kbd><kbd>−</kbd> <kbd>⌘</kbd><kbd>0</kbd> | Make everything larger, smaller, or its usual size |
| <kbd>?</kbd> | Show every shortcut |

The list of shortcuts has a switch that turns off those of a single key, such as <kbd>M</kbd>.

## Privacy

- **It talks only to GitHub**, through the `gh` command you are already signed in with. Mira stores no token, and has no account, analytics or server of its own.
- **It changes five things, and only on your click.** When you answer the factory's question, Mira posts your comment on the issue in your name, then changes the issue's labels so that the factory starts it again. When you ask for changes on a pull request of the factory, Mira comments `/factory revise` on it with your text, which starts a change round. A hidden mark in each comment keeps it from being posted twice. When you confirm a merge, Mira merges the pull request at the commit you saw, never a newer one, and only if the project's rules allow it. When you confirm a close, Mira closes the pull request without merging it, and leaves its branch. If it is one of the factory's, the factory then abandons the task and deletes the branch. When you confirm that an issue goes to the factory, Mira adds the labels `ready-for-agent` and `factory` to it, and leaves its other labels. Mira never writes to the factory's files.
- **It remembers only preferences** on your Mac: the last screen and project, hidden projects, the sizes of the window and list, the id of the last commit you read of each open pull request, the paths and content ids of the files you marked as reviewed there, your snoozes, and whether shortcuts of a single key are on. It forgets those ids and paths once the pull request is merged or closed, and a snooze once it ends.

## Contribute

[Open an issue](https://github.com/nass59/mira/issues) before a large change, so we agree on it first.

`bun run dev` opens Mira from source and reloads as you edit. Before a pull request, run what CI runs:

```sh
bun run lint
bun run typecheck
bun run test
bun run boundaries
bun run check-dependencies
```

The tests need Google Chrome, but neither the factory nor GitHub. `bun run format` fixes the formatting. `bun run screenshots` makes the pictures above again, from made-up tasks.

Good places to start:

- [CONTEXT.md](CONTEXT.md): the words Mira uses, such as task, try and outside work
- [The logs Mira reads](docs/factory-logs.md): the factory's files, and the events in them
- [Code standards](docs/agents/code-standards.md): how code is written and tested here
- [Decisions](docs/adr): why Mira is built this way
- [Product plan](docs/prd/0003-mira-shows-what-needs-you.md): what Mira shows, and what it leaves out

## License

[MIT](LICENSE) © Nassim Afrete
