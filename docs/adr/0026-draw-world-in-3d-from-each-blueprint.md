# ADR-0026: Draw World in 3D, from each project's Blueprint

| Status | Date | Deciders | PRD | Supersedes |
| --- | --- | --- | --- | --- |
| Accepted | 2026-12-30 | Nassim Afrete | [PRD-0004](../prd/0004-world-follows-each-blueprint.md) | — |

## Context
World is one SVG drawing, placed by hand: about 3,100 lines for one place and a fixed set of rooms. A stage it doesn't know is drawn in Implement, so a project with its own stages gets a wrong picture.

People who run the factory will have their own Blueprints, with more stages, branches and loops. The picture must then be computed, not drawn. The user also wants a modern, glossy look, with metal, light and moving machines.

## Decision
We will draw World with **three.js**, and build one **machine** per project from its Blueprint, because only a computed scene can follow stages nobody drew in advance.

- We use plain `three`, without a React wrapper. React keeps the labels, the rows and the buttons.
- World is always dark, also when Mira is light: the look depends on light against dark metal.
- The Blueprint comes from the factory's log. Mira guesses it from past tries when a log has none.
- What stands where is computed by plain functions, apart from the drawing, so tests need no graphics.

## Options considered
1. **three.js, one machine per project** — real metal, reflections and a camera that flies to a project. It ran at 60 frames a second in Mira's window.
2. **Compute the SVG world instead** — no new dependency and little battery, but no reflections or camera, and each shape is still drawn by hand.
3. **three.js through React Three Fiber** — closer to the rest of the code, but a second dependency, and React would sit in a loop that runs 60 times a second.
4. **Pictures made ahead in a 3D tool** — the best look, but they can't follow a Blueprint.

Six worlds were tried on the same made-up tasks: steel machines, a candy-coloured plant, white consoles, a town, a factory site and a space station. The user chose steel.

## Consequences
- **Positive:** any Blueprint gets a right picture, and a new project gets its machine without any work.
- **Positive:** the SVG world goes away, with its hand-placed rooms.
- **Negative:** one large dependency. The whole prototype, with three.js, is 0.7 MB.
- **Negative:** 3D uses more battery. World draws only when something moves and it can be seen. Measured on an M4 Max with eight machines, all of Mira takes about 7% of one core at rest, 35% with work running, and 1% hidden.
- **Negative:** a canvas says nothing to a screen reader, so the rows under it must carry everything.
- **Negative:** a light Mira gets one dark screen.
- **Follow-ups:** the factory logs its Blueprint. The release build's security rules (CSP) must be checked, since only a development build was tried.

## Revisit when
World takes more than 10% of one processor core while nothing moves, WebGL fails on a Mac that Mira supports, or a Blueprint gets so big that its machine can't be read.

## Sources
Prototype in [`docs/mockups/world-3d`](../mockups/world-3d/index.html). Sessions with Claude Code, 2026-12-30.
