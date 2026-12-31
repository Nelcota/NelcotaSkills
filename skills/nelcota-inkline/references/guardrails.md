# Guardrails for alignment fixes

An alignment fix is right when the element lands on the line for the same
reason its peers do. A fix that lands it there by a different route passes
today's audit and breaks at the next breakpoint, theme or content change.

## Contents

- Never
- Fix by cause
- Optical compensation
- When a fix does not converge

## Never

- **Magic numbers.** `padding-left: 13px` to match peers at 16px minus a 3px
  border is a coincidence, not a fix. Use the token or a multiple of the
  scale the report detected (`scale.base`).
- **Nudges.** Negative margins, `transform: translate`, `position: relative`
  with `left` or `top`, or `margin-top: -1px` to push an element into line.
  They hide the cause and stack: the next fix needs another nudge.
- **`!important`** to win over the rule the report named. Change that rule.
  (A global switch that turns motion off, such as a `prefers-reduced-motion`
  reset, is not a fix for a finding and stays as it is.)
- **Editing the report's reference** to match the deviant. The truth is the
  majority; move the minority.
- **Changing a token** (`--space-3`, `--radius`) or a component shared with
  other screens without telling the user. Say what else will move and ask.
- **Hiding a finding** with `--ignore` or a higher threshold to make the
  audit pass. Ignore only what is not meant to align (charts, maps, media),
  and say so.

## Fix by cause

| Cause | Fix |
|---|---|
| An active or selected state adds a border (`border-left: 3px`) | Draw it without taking space: `box-shadow: inset 3px 0 0 var(--accent)`, or give every state a transparent border of the same width |
| A one-off inline style (`style="width: 18px"`) | Remove it so the shared rule applies |
| A wrapper with extra padding (`.footer { padding-left: 2px }`) | Remove it, or use the same token as the sibling wrapper |
| A shorthand with one side on another token (`padding: 10px var(--space-4) 10px var(--space-3)`) | Use the same token on both sides: `padding: 10px var(--space-4)` |
| `align-items: flex-start` on a row of icon and text | `align-items: center` |
| A row of tabs or filters pulled out by a negative margin, so the chosen one's fill starts before the fields | Remove the negative margin: the fill starts on the line and every label is indented by the same padding. Keep the margin only if no state draws a fill or border |
| A label one pixel off center beside an icon, no CSS difference | `text-box: trim-both cap alphabetic` on the label, so its box is its cap height |
| Icons of different widths in a column (`width: auto`) | A fixed frame on every icon (`inline-size: 1.25rem`), so the column follows the frame |
| A trailing badge with its own margin | Remove the margin; the row's padding sets the edge |
| The icon's drawing is off center in its viewBox (`artwork`) | Fix the SVG's viewBox or paths, or swap the icon. Not CSS |

## Optical compensation

An `optical` finding is an icon that is deliberately off its box's center
so it looks centered: a play triangle shifted right, an arrow nudged toward
where it points. Leave these alone. If the user wants one added, shift the
artwork in the SVG (its viewBox or paths), not the element.

## When a fix does not converge

If a cluster is still there after two attempts, or a fix creates a new
cluster elsewhere (`compare` lists it as `new miss`), stop. Undo the last
attempt, show the user the cluster (its cause, the screenshot) and what you
tried. A `partial: true` cause means the measurement could not pin one
declaration: inspect the element in DevTools before editing.
