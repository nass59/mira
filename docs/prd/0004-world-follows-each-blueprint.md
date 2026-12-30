# PRD-0004: World follows each project's Blueprint

| Status | Author | Last updated | Extends |
| --- | --- | --- | --- |
| Approved | Nassim Afrete, with Claude | 2026-12-30 | [PRD-0003](0003-mira-shows-what-needs-you.md) |

## TL;DR

World becomes a dark 3D floor with one steel machine per project. Each machine is built from that project's Blueprint, so it shows the project's real stages, branches and loops. The other screens follow the Blueprint too.

## Problem

Mira is for people who run the factory, and each project can have its own stages. Today Mira assumes five.

- **World is wrong for other stages.** A crate in a `qa` stage stands in Implement.
- **The other screens are wrong too.** When `qa` sends work back, the task page says "Passed to implement", hides the steps to come, and Results doesn't count it.
- **All projects share one line**, so you can't see which project is busy.

## Words

[CONTEXT.md](../../CONTEXT.md) defines them. New: a **Blueprint** is the stages a project's tasks can go through. A **machine** is a project's place in World, with a **station** for each stage.

## What you see

The [prototype](../mockups/world-3d/index.html) shows the look: choose Steel. It doesn't show every rule below.

### The floor

- Every project the factory worked on has a machine, unless it is hidden. A project with only outside work has none.
- Machines stand in the order the factory first worked on them. A new one goes at the end, so the others don't move.
- World opens on all of them. Choosing a project in the sidebar, or clicking its machine, flies to it. Clicking a station goes closer, and `Esc` goes back.
- World is always dark, also when Mira is light.

### A machine

| Part | Shows |
| --- | --- |
| Station | One stage, with its name, a machine and a robot. A stage Mira doesn't know gets a plain console |
| Belt | The normal way: one line, folded when long, with a second belt for a branch |
| Return belt | All work sent back, on one belt along the front |
| Drone | New work arriving, merged work leaving, and the exceptions: a task that stops early to ask you something, or that starts at Implement |
| Orange tray | What waits for you in this project. Crates stack when there are many |

Blue only means running, and orange only means waiting for you. Project colours are on crates, names and small parts.

### Power

| State | World |
| --- | --- |
| Factory on | Warm strips glow and drones hover |
| Quiet project | Its machine keeps a faint glow |
| A day's limit reached | Running work goes on, and the drones that bring work land. The title says "Today's limit is reached" |
| Factory off | The floor goes dark, except the orange trays. The title says "Factory off" |

Otherwise the title counts what is on the machines, such as "2 running, 3 waiting for you". Outside work is not in World, so Home can count more. Amounts stay in the sidebar.

### The other screens

- Work is **sent back** when it goes to an earlier stage of its Blueprint. Every screen uses this one rule.
- The steps to come on a task's page are read from the Blueprint.
- In Results, "Sent back by review" becomes "Sent back": the share of tasks sent back, among those that reached a stage that can send work back. For projects with the usual stages, the numbers stay the same.

### When 3D is not enough

- The rows under the picture stay, as real buttons, for the keyboard and screen readers.
- With reduced motion, the picture is still and changes with the data.
- If 3D can't start, a short note says so, and the rows remain.

## How it works

The log's `delivery.started` already names the Blueprint. The factory adds its shape in new, optional fields: `start`, and `stages`, each with the stages it can go to. For older logs, Mira guesses it from the stages that past tries went through.

A machine follows the newest Blueprint. It keeps a station for a removed stage while a task on screen used it. The 24-hour replay follows the same rule, so a machine doesn't change shape while you watch.

> **Decision:** three.js draws World, and plain functions decide what stands where ([ADR-0026](../adr/0026-draw-world-in-3d-from-each-blueprint.md)).

> **Risk:** battery. Likelihood: medium; impact: high, since Mira stays open all day. Mitigation: draw only when something moves and World can be seen, and measure it before the old World goes away.

> **Risk:** a Blueprint that is long and also branches may be hard to lay out. Likelihood: medium; impact: medium. Mitigation: never fold between a branch and where it joins again, and test the layout with odd Blueprints.

## Steps

1. **The factory logs its Blueprint** (in the factory's repo).
2. **Mira reads it**, guesses it for older logs, and every screen but World follows it.
3. **The new World**, beside the old one until it is complete: machines, belts, trays, drones, camera and power.
4. **Replay, access and battery.** Then the old World goes away, and the README gets new pictures.

## Not included

- A light version of World.
- Choosing how a station looks.
- Outside work in World.
- Which project a running factory serves: its marker doesn't say.
- Downloading Mira and its updates ([#106](https://github.com/nass59/mira/issues/106)), which comes after.

## Alternatives considered

| Option | Why rejected |
| --- | --- |
| One line that all projects share, as today | Projects can have different stages |
| A belt for every possible route | Unreadable once several stages can end early or send work back |
| One shared place for what waits for you | It repeats Home, and hides which project it is about |
| A control tower with the day's costs | It repeats the sidebar, which is beside World |
| New World first, other screens later | A crate would go back while its page says "Passed to implement" |

## Success

- A project with a stage Mira has never seen shows the right stations, without a change in Mira.
- You can say which project is working, and which one waits for you, within 5 seconds of opening World.
- World, a task's page and Results always agree on what was sent back.
- World stays at 60 frames a second with eight machines on the user's Mac.

## Open questions

None. Owner: Nassim Afrete, who approves it.

## Links

- [PRD-0003](0003-mira-shows-what-needs-you.md) still holds, except that World no longer keeps its design.
- Sessions with Claude Code, 2026-12-30.
