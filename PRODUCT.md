# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

A Mac app: a React page in a Tauri window. There is no iOS, Android or hosted version.

## Users

**First, its author.** One developer who lets agents work on the GitHub issues of several projects, and keeps Mira open all day beside other work. Their job is to find what needs a decision, understand it, and decide.

**Later, other developers who run the factory** with their own projects and Blueprints. Design must already work for them: nothing may assume the author's projects, stages or habits.

Someone without the factory can open Mira and see what GitHub knows, but is not a main audience.

## Product Purpose

The factory, a separate system, turns GitHub issues into pull requests by running agents. It can't review a pull request, answer a question or take over a task that failed. Mira gathers those moments from every project in one window, and shows what the work cost and whether the factory gets better.

Success, from [PRD-0003](docs/prd/0003-mira-shows-what-needs-you.md) and [PRD-0004](docs/prd/0004-world-follows-each-blueprint.md):

- You can say what needs you within 5 seconds of opening Mira, without checking GitHub.
- "All clear" is never shown while something waits in a visible project.
- You can go through three waiting tasks without the mouse.
- You find any past task in under 10 seconds.
- You can say which project works, and which waits for you, within 5 seconds of opening World.

## Positioning

Mira reads the factory's own logs and GitHub together. It can therefore show one task from issue to merge, with every try, step, report and cost, and let you decide in the same place. It says "All clear" only when GitHub has just confirmed it.

## Operating Context

- **Home** holds what waits for you, what runs, what comes next and what just finished, with the chosen task beside the list.
- **World** shows one 3D machine per project, and replays the last 24 hours.
- **History** holds every task by day, costs, and results compared with the 14 days before.
- Each project also has a page, opened from the sidebar.
- Notifications and a count on the Dock icon bring you back. Closing the window hides Mira.
- Mira is used next to GitHub, which its main buttons open, and a terminal, where the factory runs.

## Capabilities and Constraints

- On GitHub, Mira does five things, each on your click: answer a question, ask for changes, merge, close a pull request, and send an issue to the factory.
- It never writes to the factory's files. On the Mac it keeps only small preferences, never a copy of factory or GitHub data ([ADR-0021](docs/adr/0021-mira-is-a-read-only-view-of-the-factory.md)).
- It talks only to GitHub, through the `gh` command. It has no account, analytics or server of its own.
- The factory may be off, and GitHub may not answer. Both are normal states that every screen must handle.
- The UI is built with ui-sdk and Tailwind, on the tokens in `apps/desktop/src/styles.css` ([ADR-0005](docs/adr/0005-ui-with-ui-sdk-react.md), [ADR-0022](docs/adr/0022-style-screens-with-tailwind.md)). World uses three.js ([ADR-0026](docs/adr/0026-draw-world-in-3d-from-each-blueprint.md)). There is no custom Rust.
- Words come from [CONTEXT.md](CONTEXT.md), which also lists the ones to avoid. Task, try, Blueprint, outside work, sent back and snoozed each have one meaning.

## Brand Commitments

- The name is Mira. Its icon is `apps/desktop/src-tauri/icons/icon.svg`.
- The line is "See what your agents are building, what it costs, and what needs you."
- The voice is plain and exact: short sentences, simple words, the answer first ([documentation standards](docs/standards/documentation-standards.md)).
- Approved in the PRDs: Mira follows the Mac's light or dark theme, World is always dark, and a state's colour never means anything else.

## Evidence on Hand

- Screenshots in `docs/images/readme/`, made from made-up tasks by `bun run screenshots`.
- Mock-ups in `docs/mockups/`.
- World's measured battery use, in ADR-0026.

There are no testimonials, user numbers, press or download to show. The factory is private. Don't invent any of these.

## Product Principles

1. **Decisions come first.** What waits for you leads. Watching the factory work comes second.
2. **Never claim without proof.** "All clear" needs a fresh answer from GitHub. When Mira can't check, it says so.
3. **Act only on your click.** Mira changes nothing on GitHub by itself, and shows what will happen before a merge, a close or a send to the factory.
4. **Follow each Blueprint.** No screen assumes a fixed set of stages. A stage Mira has never seen still shows correctly.

## Accessibility & Inclusion

The bar is WCAG 2.2 AA. This is a target: the current screens have not been audited against it.

- Everything works with the keyboard, and with the mouse.
- A state never relies on colour alone: each has its own icon or words.
- With reduced motion, World is still and changes only with the data.
- The rows under World carry everything its picture shows, as real buttons.
