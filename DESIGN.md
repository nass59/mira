---
name: Mira
description: A quiet board where one lit block says what needs you
colors:
  furnace-orange: "#ff7a3d"
  furnace-orange-text: "#a83e00"
  furnace-orange-text-dark: "#ff8f5a"
  furnace-orange-wash: "#ffeadf"
  furnace-orange-wash-dark: "#36200f"
  arc-blue: "#1d5fd1"
  arc-blue-dark: "#7db7ff"
  arc-blue-wash: "#e3edfd"
  arc-blue-wash-dark: "#16243a"
  go-lamp-green: "#4fcf8b"
  go-lamp-green-dark: "#62d99b"
  go-lamp-green-text: "#167a45"
  go-lamp-green-text-dark: "#62d99b"
  go-lamp-green-wash: "#e2f6ea"
  go-lamp-green-wash-dark: "#12291d"
  fault-red: "#c4233f"
  fault-red-dark: "#ff8391"
  fault-red-wash: "#fde8eb"
  fault-red-wash-dark: "#361a1f"
  return-purple: "#7a35c2"
  return-purple-dark: "#c9a7ff"
  on-lit: "#180b04"
  canvas: "#e9e7e3"
  canvas-dark: "#070708"
  page: "#ffffff"
  page-dark: "#141416"
  panel: "#faf9f7"
  panel-dark: "#1a1a1d"
  raised: "#ffffff"
  raised-dark: "#232327"
  hover: "#f0eeea"
  hover-dark: "#232327"
  line: "#e3e0db"
  line-dark: "#29292d"
  ink: "#17161a"
  ink-dark: "#f5f5f6"
  soft: "#66636c"
  soft-dark: "#96969e"
  project-1: "#806aec"
  project-1-dark: "#9184f7"
  project-2: "#1597a8"
  project-2-dark: "#24a3b5"
  project-3: "#d39e00"
  project-3-dark: "#f2cf45"
  project-4: "#d94a8c"
  project-4-dark: "#e8649f"
  project-other: "#77747c"
  project-other-dark: "#83838b"
typography:
  figure:
    fontFamily: "system-ui, sans-serif"
    fontSize: "54px"
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: "-0.04em"
  stat:
    fontFamily: "system-ui, sans-serif"
    fontSize: "32px"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  title:
    fontFamily: "system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    letterSpacing: "-0.01em"
  report:
    fontFamily: "system-ui, sans-serif"
    fontSize: "15.5px"
    fontWeight: 400
    lineHeight: 1.6
  body:
    fontFamily: "system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
  caption:
    fontFamily: "system-ui, sans-serif"
    fontSize: "12.5px"
    fontWeight: 400
  mono:
    fontFamily: "ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "12.5px"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  sm: "8px"
  md: "10px"
  lg: "12px"
  xl: "14px"
  2xl: "18px"
  full: "9999px"
spacing:
  unit: "4px"
  pane-gap: "8px"
  stack: "14px"
  card: "18px"
  page-x: "28px"
  section: "28px"
components:
  button-your-turn:
    backgroundColor: "{colors.furnace-orange}"
    textColor: "{colors.on-lit}"
    rounded: "{rounded.full}"
    padding: "9px 18px"
  button-merge:
    backgroundColor: "{colors.go-lamp-green}"
    textColor: "{colors.on-lit}"
    rounded: "{rounded.full}"
    padding: "0 18px"
    height: "36px"
  button-quiet:
    backgroundColor: "{colors.hover}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    padding: "0 18px"
    height: "36px"
  button-quiet-hover:
    backgroundColor: "{colors.panel}"
  button-close-hover:
    backgroundColor: "{colors.fault-red-wash}"
    textColor: "{colors.fault-red}"
  button-tool:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  button-tool-pressed:
    backgroundColor: "{colors.arc-blue-wash}"
    textColor: "{colors.arc-blue}"
  lit-block:
    backgroundColor: "{colors.furnace-orange}"
    textColor: "{colors.on-lit}"
    rounded: "{rounded.lg}"
    padding: "14px 18px 16px"
  lit-block-clear:
    backgroundColor: "{colors.go-lamp-green}"
  task-row:
    backgroundColor: "{colors.page}"
    rounded: "{rounded.lg}"
    padding: "10px"
  task-row-hover:
    backgroundColor: "{colors.panel}"
  task-row-current:
    backgroundColor: "{colors.hover}"
  state-icon:
    backgroundColor: "{colors.hover}"
    rounded: "{rounded.sm}"
    size: "26px"
  state-icon-solid:
    backgroundColor: "{colors.furnace-orange}"
    textColor: "{colors.on-lit}"
  nav-item:
    textColor: "{colors.soft}"
    rounded: "{rounded.md}"
    padding: "4px 10px"
    height: "34px"
  nav-item-current:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
  card:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.xl}"
    padding: "16px 18px 18px"
  count-badge:
    backgroundColor: "{colors.furnace-orange}"
    textColor: "{colors.on-lit}"
    rounded: "{rounded.full}"
    padding: "1px 7px"
---

# Design System: Mira

## Overview

**Creative North Star: "The Signal Board"**

Mira is a board you glance at all day. Most of it is neutral and quiet. One block at the top of Home lights up when something needs you, and you can read it from across the room.

Colour is the signal, so it is spent only where it means something. Orange waits for you, blue runs, green passed or merged, red failed, purple was sent back. When GitHub has not answered, the block loses its colour: a dark lamp is more honest than a wrong one.

The screens are flat panels on a deeper canvas, with rounded corners, a few big numbers and short text. They follow the Mac's light or dark theme. World is the one exception: a dark, steel, 3D room where light and gloss are allowed.

Mira is never a dashboard of equal cards. Each screen says what comes first, by size, order and one lit block.

**Key Characteristics:**

- One lit block answers first; everything else stays quiet.
- Five signal colours, each with one meaning, and always with an icon or words.
- Flat panels: tone and a 1px line separate them, never a shadow.
- A small, tight type scale on the Mac's own font, with a few very large figures.
- Light and dark have equal weight. World is always dark.

## Colors

Warm, near-grey neutrals carry the screen, and five factory colours carry the signals. All values live in `apps/desktop/src/styles.css` as `light-dark()` pairs. Tailwind's own palette is removed, so only the names below exist. In this file, a name with `-dark` is the dark theme's value.

### Primary

- **Furnace Orange** (`you`, #ff7a3d in both themes): something waits for you. It fills the lit block, the solid state icon, the count badge and the main button.
- **Furnace Orange as text** (`warn`, #a83e00 / #ff8f5a): the words of a waiting state, and warnings such as a limit that is close. Its wash (`warn-wash`) sits behind notices.

### Secondary

- **Arc Blue** (`work`, #1d5fd1 / #7db7ff): the factory is running this. Links, the focus ring and a pressed tool button use it too. Its wash is `work-wash`.
- **Go-Lamp Green** (`ok-fill`, #4fcf8b / #62d99b): passed, merged, all clear. As a fill it is on the clear block, the Merge button and passed steps. As text it is `ok` (#167a45 / #62d99b), with the wash `ok-wash`.
- **Fault Red** (`bad`, #c4233f / #ff8391): failed, removed, or a choice that closes something. Its wash is `bad-wash`.
- **Return Purple** (`back`, #7a35c2 / #c9a7ff): a later step sent the work back, and the factory goes on by itself. It is only in a task's steps: the piece of the bar, and the icon and words of its row, so one leads to the other. It is close to the violet of `--project-1`, so never put it next to project colours.

### Tertiary

- **Project colours** (`--project-1` to `--project-4`): violet, teal, yellow and pink, in that order. They say whose work it is, on swatches, project icons, cost charts and World's crates. A fifth project gets grey (`--project-other`).

### Neutral

| Name | Light / dark | Use |
| --- | --- | --- |
| Canvas (`--canvas`) | #e9e7e3 / #070708 | The window behind every panel, and the sidebar |
| Page (`page`) | #ffffff / #141416 | The main panels |
| Panel (`panel`) | #faf9f7 / #1a1a1d | A card on a page, and a hovered row |
| Raised (`raised`) | #ffffff / #232327 | The current screen in the sidebar, and a chart's tooltip |
| Hover (`hover`) | #f0eeea / #232327 | The opened row, quiet buttons, icon tiles and loading bars |
| Line (`line`) | #e3e0db / #29292d | 1px borders and dividers |
| Ink (`ink`) | #17161a / #f5f5f6 | Main text |
| Soft (`soft`) | #66636c / #96969e | Second-level text and resting icons |
| On lit (`on-you`) | #180b04 in both | Text and icons on an orange, green or project fill |

**Hatch** (`bg-hatch`), thin diagonal lines, stands for what is not known or not used yet: the rest of a limit, a step to come, an unsure block.

Code has its own four colours (`code-word`, `code-string`, `code-number`, `code-name`). None is green or red, because those mark added and removed lines.

### Named Rules

**The One Meaning Rule.** A state's colour never means anything else. If a new element needs colour only to look good, it gets none.

**The Solid Orange Rule.** In a list, only what waits for you gets a solid icon. Every other state has a coloured icon on a neutral tile.

**The Dark Lamp Rule.** Without a fresh answer from GitHub, the block has no colour. It is never green on old data.

**The Dark Text Rule.** Text on an orange or green fill is nearly black (#180b04), in both themes. White on Furnace Orange reaches only 2.6:1.

## Typography

**Display, body and label font:** the Mac's own (`system-ui, sans-serif`)
**Mono font:** `ui-monospace, "SF Mono", Menlo, Consolas, monospace`

One family, so Mira feels like part of the Mac. Size and weight do the work: a dense 12.5 to 15.5px range for reading, then a jump to large figures. Digits are tabular everywhere, so times and costs line up.

### Hierarchy

- **Figure** (500, 54px, 1.1, -0.04em): the one number that a view is about, such as how many things need you, or what 14 days cost. On the lit block its line height is 1.
- **Stat** (500, 32px, 1.2, -0.03em): the number of a card or a result.
- **Headline** (600, 24px, 1.2, -0.02em): a task's title, and the title of a screen, such as History or World. An `h1` without its own style has this look, with a line height of 1.25, as on the lit block.
- **Title** (600, 17px, -0.01em): the lead line of a report, and the name Mira.
- **Report** (400, 15.5px, 1.6): what an agent wrote, at most 76 characters wide.
- **Body** (400, 14px, 1.45): the default. A name in a row or a step is 550, a section's heading 600 or 650.
- **Label** (500, 13px): group headings, filters and second lines. As plain second-level text it is 400.
- **Caption** (400, 12.5px): ages, amounts and chart axes. Code uses the same size in mono.

### Named Rules

**The One Figure Rule.** A view has at most one 54px number. A second one means the view answers two questions.

**The Plain Case Rule.** Labels are in sentence case. No capitals, no wide tracking.

## Layout

The window is a 240px sidebar and the content, with 8px between panels and to the window's edge. It opens at 1360 by 800px, and is never smaller than 800 by 560px.

- **Home and History** are two panes. The list starts at 396px and you can drag it from 300 to 640px, or click the line to go through 300, 396 and 640px. The opened task takes the rest, at least 420px.
- **Below 1081px** (the one breakpoint, `wide`), a single pane shows either the list or the task, with "Back to the list".
- **Below 720px of height** (`short`), the sidebar has 12px between its parts and today's card has no bars, so the projects keep their rows. Below 500px the whole sidebar scrolls.
- **⌘+ and ⌘−** make the whole page larger or smaller, which leaves it fewer pixels. At 200% the first window is 680 by 400px, and every screen must still work there.
- **An opened task's buttons** are at the right of its title. Where the task has less than 520px, they go below it.
- **Reading width:** a task, a project page and the costs sit in a centred column of at most 780px.
- **World** fills its panel: a title, the picture (at least 340px tall), then the rows. Where the rows have less than 600px, a task's title goes on a line of its own.

Spacing is in steps of 4px, with halves and quarters for optical fit. A page has 24px above, 28px at the sides and 32px below. Blocks in a page are 14px apart, and the sections of a task 28px. What you review of a pull request is one section: Merge and Close, then 14px below them a row each for its checks, reviews, changes and your request, 6px apart.

Rows are dense on purpose: 26px icon, text, then an age at the right. Text truncates or wraps inside its column (`minmax(0, 1fr)`), so a long title never pushes the age away.

## Elevation & Depth

Mira is flat. Depth comes from tone: canvas, then page, then panel, with a 1px line around each panel. In the dark theme, what is higher is lighter.

### Shadow Vocabulary

- **Floating** (`box-shadow: 0 1px 2px light-dark(oklch(0 0 0 / 0.06), oklch(0 0 0 / 0.4)), 0 8px 24px -8px light-dark(oklch(0 0 0 / 0.16), oklch(0 0 0 / 0.6))`): comes from ui-sdk, and is only on dialogs and menus. A dialog also has a 70% white or black veil behind it.

### Named Rules

**The Flat Rule.** Nothing that stays on a screen has a shadow, a blur or a gloss. Only what floats above it, and closes again, may have the one shadow.

**The Steel Stays in World Rule.** Metal, reflections and glow belong to World's 3D picture. They never leak into panels, buttons or icons.

## Shapes

Corners are round, and get rounder with size: 8px for icon tiles, notices and code, 10px for sidebar items and small controls, 12px for rows and the lit block, 14px for cards, 18px for the main panels.

Actions are pills. So are count badges and World's labels. Data marks are nearly square, so they read as data: 3px on swatches, 4px on bars.

Icons are drawn on a 16px grid with a 1.6px round line. A project's icon is an 18px tile with 5px corners and a 3px stripe of its colour beside it.

The lit block has the one ornament on Mira's flat screens: faint white rings that start from its top right corner. They show only when the block has a colour.

## Components

### Buttons

Calm pills that say exactly what they do.

- **Shape:** fully round, 36px high, 18px at the sides, weight 600.
- **Your turn:** Furnace Orange fill with nearly black text. It opens the one place on GitHub to go next, and ends with ↗. There is one per task.
- **Merge:** Go-Lamp Green fill with nearly black text and the merge icon. While GitHub has not said yes, the same button is neutral, so only its colour changes.
- **Quiet:** `hover` fill with a 1px inset line. Cancel and every other action.
- **Snooze:** a quiet round button of 36px, like the one it goes beside, with only a moon in `soft`. It is rarely used, so it has no word. The moon is full while the task sleeps, with until when beside it.
- **Close:** quiet, with a Fault Red icon. The whole button turns red only on hover.
- **Hover:** a coloured fill gets 14% white. A quiet one goes to `panel`.
- **Focus:** a 2px ring in `--ui-ring`, 2px outside the button.
- **Disabled:** the text goes to `soft`. While something is being sent the button uses `aria-disabled`, so it keeps the focus.
- **Tool button:** World's replay controls are 10px corners, 13px text, `panel` fill and a line. Pressed, the line and text are Arc Blue on its wash.

### Lit block

The signature of Mira, at the top of Home's list. It is at least 108px high, with 12px corners.

- **Something waits:** Furnace Orange, a 54px count, and how long the first has waited.
- **All clear:** Go-Lamp Green, only after a fresh answer from GitHub.
- **Not sure:** no colour, the hatch at its right side, a line around it, and words that say why.

### Task rows

Two heights show what matters. A tall row (10px above and below) has a solid icon, the title at 550, and a second line with project, state and changed lines. Every other task is one 13 to 14px line with a neutral icon tile.

- **Hover:** `panel`. **Opened:** `hover`, set by `aria-current`.
- **Focus:** the ring is inside the row, as the list clips it.

### State icons

A 26px tile with 8px corners. Each state has its own drawing, so it can be read without its colour. Solid orange means it waits for you.

### Cards and notices

- **Card:** `panel` fill, a line, 14px corners, 16px above and 18px at the sides and below. It has a quiet name, then a 32px figure. Cards hold amounts, not navigation.
- **Notice:** a wash in the state's colour, text in the same colour at 550, 8px corners, no line.

### Fields

A text box has a 1px line stronger than the panels' own (`--ui-input`), 10px corners and at least 70px of height. It grows with its text up to 320px. Its label is above it, and its help text below. A problem shows as a notice, and your text stays.

### Navigation

- **Sidebar items:** 34px high, 10px corners, `soft` text at 500. The current screen is on `raised` with a line and `ink` text. The chosen project is only bolder.
- **Find:** a field-like button that shows ⌘K and opens a 620px dialog near the top.
- **Filters:** one segmented control in History.
- **Groups:** a plain heading with its count and a › that turns when open.

### Loading and motion

What is still to come is a `wait` bar as tall as its letters, in a line as tall as its text, so nothing moves when the text arrives. `wait` is ink at 15 to 17%, so it shows on any surface. It pulses only when the Mac allows motion.

Motion is otherwise nearly absent: the Merge button takes 200ms to turn green. World moves only while work runs, and is still with reduced motion.

### World

A dark picture in both themes (`always-dark`), with one steel machine per project. Its pills name each machine: Arc Blue when it runs, Furnace Orange when it waits for you, `raised` otherwise. The rows under it carry everything the picture shows. A drag turns the picture, and so do two 32px tool buttons in its bottom corner.

### Changes

A line of a diff is 24px high, so its number is a big enough target. A wrapped line adds 18px for each row of text.

## Do's and Don'ts

### Do:

- **Do** let one thing lead each view: the lit block, the task's title, or one 54px figure.
- **Do** give each state its own icon or words beside its colour.
- **Do** use the tokens in `styles.css`, and check both themes and World.
- **Do** put nearly black text (#180b04) on every orange or green fill.
- **Do** use the hatch for what is unknown or not used yet.
- **Do** keep the place of what is loading, so nothing jumps.
- **Do** show a keyboard shortcut in the button's `title` and `aria-keyshortcuts`.

### Don't:

- **Don't** build a dashboard of equal cards. If all tiles weigh the same, nothing says what comes first.
- **Don't** use orange, blue, green, red or Return Purple as decoration, or as a project's colour.
- **Don't** use Furnace Orange #ff7a3d as text on a light page. Use its text value, #a83e00.
- **Don't** show green while GitHub has not answered.
- **Don't** add shadows, gradients or glass to a panel, a card or a button.
- **Don't** add a second orange button to a task.
- **Don't** colour a chart by state when it compares projects. Use the project colours.
