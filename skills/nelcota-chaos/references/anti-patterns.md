# Causes and their fixes

Every group names one cause. This is the structural fix for each, in CSS and
in Tailwind, and the shortcut that only hides it. Fix in the component that
owns the declaration, so every screen that uses it gets the fix.

## Contents

- [Width: what makes a page or a card too wide](#width)
- [Height: what cuts text off at the bottom](#height)
- [Clipped text](#clipped-text)
- [Popups](#popups)
- [Controls](#controls)
- [Data states](#data-states)
- [Jumps](#jumps)
- [Accessibility](#accessibility)
- [Runtime](#runtime)

## Width

| Cause | Why it breaks | Fix | Not this |
|---|---|---|---|
| `flex-min-width` | A flex item keeps `min-width: auto`: it cannot get narrower than its longest word, so a long email pushes the row out | `min-width: 0` on the item (`min-w-0`), then let its text wrap: `overflow-wrap: break-word` (`break-words`) | `overflow: hidden` on the card |
| `grid-track-min` | A `1fr` or `auto` track means `minmax(auto, 1fr)`: its content sets its minimum width | `grid-template-columns: minmax(0, 1fr)` (`grid-cols-[minmax(0,1fr)]`), or `min-width: 0` on the item | a fixed track width |
| `nowrap-text` | `white-space: nowrap` puts all of it on one line | Drop it. A row of tabs or chips that must stay on one line scrolls in its own box: `overflow-x: auto; min-width: 0` | `overflow-x: hidden` on an ancestor |
| `unbreakable-text` | A word of 20+ characters (email, URL, token) with no break allowed | `overflow-wrap: break-word` (`break-words`) on the text, with `min-width: 0` when it is a flex item. In a table cell only `anywhere` lets the column shrink: put it on the cell that holds the long text | `overflow-wrap: anywhere` or `word-break: break-all` on the page, the form or the row: every short text in it can shrink to one letter |
| `no-wrap-row` | A toolbar of buttons that cannot wrap | `flex-wrap: wrap` (`flex-wrap`), or move extra actions into a menu at that width | shrinking the font |
| `fixed-width` | A `width` (or `min-width`, or `flex-shrink: 0`) wider than the screen | `max-width: 100%` (`max-w-full`) or a flexible width | a media query per device |
| `wide-content` | A table or `pre` is wider than the screen by nature | Wrap it in its own scroller: `overflow-x: auto` (`overflow-x-auto`) | hiding columns without telling |
| `offscreen-position` | An absolute box placed past the edge | Anchor it inside (`inset-inline-end: 0`), or render it in the top layer | `overflow: hidden` on the parent |
| `masked-overflow` | `overflow-x: hidden` on `html`, `body` or a page-wide wrapper hides an element that still overflows: content is cut off and unreachable | Remove the mask and fix the element in `els` by its own cause | **forbidden**: the mask itself is the bug |

## Height

| Cause | Fix | Not this |
|---|---|---|
| `fixed-height` | `min-height` instead of `height` (`min-h-*`), so the box grows with zoom and translations | a smaller font, `line-clamp` on critical text |
| `max-height-clip` | Let it scroll (`overflow-y: auto`) or raise `max-height`. Never cut text off | `overflow: hidden` |
| `overlap` | Remove the fixed size or offset that lets one element run into the other; let the container grow | `z-index` |

## Clipped text

| Cause | Fix | Not this |
|---|---|---|
| `clip-without-ellipsis` | Let the text wrap. If it must stay on one line and is not critical: `text-overflow: ellipsis` and the full text in `title` (`truncate`) | leaving it cut mid-letter |
| `critical-truncated` | Money, errors, alerts and statuses are never truncated: let them wrap (`break-words`) or give them their own line. Only if one line is a hard requirement, keep the full value in an accessible tooltip (`title` or `aria-describedby`, or `data-chaos-ignore` for custom JS tooltips) | **forbidden**: blind `truncate` on critical information |

What counts as critical: text with a currency amount, and anything inside
`[role="alert"]`, `[role="status"]`, a live region, `[aria-invalid="true"]`,
or an element whose class contains `error`, `alert`, `price`, `amount`,
`balance` or `total`.

## Popups

| Cause | Fix | Not this |
|---|---|---|
| `ancestor-clip` | A container with `overflow: hidden` (often only for rounded corners) cuts the menu. Render the popup in the top layer (`popover`, `<dialog>`) or a portal; or drop the overflow if nothing else needs it (rounded corners do not) | a bigger card, `overflow: visible` on everything |

## Controls

| Cause | Fix | Not this |
|---|---|---|
| `wrapping-control` | A button or tab whose label breaks onto two lines: give the row room (`flex-wrap`), or icon-only controls with `aria-label` at that width | `white-space: nowrap` alone, which moves the break into overflow |
| `breakable-word` | `overflow-wrap: anywhere` or `word-break: break-all` cuts a word that had room ("R$" becomes "R" over "$"). Use `overflow-wrap: break-word` (`break-words`) where the property is set, or move `anywhere` to the one text that needs it. A prefix, suffix or unit also gets `white-space: nowrap; flex-shrink: 0` (`whitespace-nowrap shrink-0`) | a fixed width for the prefix, a smaller font |
| `squeezed-affix` | The prefix or suffix of a field ("R $", "/ mês") wraps because the field takes the whole row: `white-space: nowrap; flex-shrink: 0` on it, `min-width: 0` on the field | removing the space from the text |
| `small-target` | Under 24×24px with neighbours closer than 24px (WCAG 2.5.8): padding or a bigger hit area (44×44px is better on touch), or more space between | an invisible pseudo-element that overlaps the neighbour |
| `no-submit-lock` | A double click sent two writes: disable the control (`disabled`, `aria-busy="true"`) from the click until the request settles, in `finally`; make the endpoint idempotent too | debouncing the click alone |

## Data states

| Cause | Fix | Not this |
|---|---|---|
| `no-empty-state` | When the list is empty, render an empty state: what is missing and what to do next | hiding the section |
| `no-error-state` | Catch the failure and show a message with a retry action, near the data that failed | `.catch(() => {})` (**forbidden**: a swallowed error) |
| `endless-loading` | End the loading state in `finally`, on error and on timeout too | a spinner with no exit (**forbidden**) |
| `blank-screen` | An error boundary or fallback around the data: never an empty page | |
| `raw-value` | Format missing values: a dash, "Not set", or hide the field. Never print `null`, `undefined`, `NaN`, `[object Object]` or `Invalid Date` | |
| `no-image-fallback` | On `error`, show initials or a placeholder and hide the broken image | an `alt` text that overflows the frame |
| `unreserved-space` | Reserve the space before the data arrives: a skeleton of the same size, `min-height`, or `aspect-ratio` / `width` and `height` on images | loading everything before the first paint |

## Jumps

| Cause | Fix | Not this |
|---|---|---|
| `unsized-media` | `width` and `height` attributes with `height: auto` in CSS, or `aspect-ratio` (`aspect-square`) | a fixed height on the card |
| `font-swap` | A fallback `@font-face` with `size-adjust` and `ascent-override` that match the web font, `font-display: optional`, a `preload` for the font | hiding the text until the font loads |
| `late-message` | One line kept under the field for its message (`min-height`), or the message where it pushes nothing | validating only on submit |
| `label-size` | The width of the longest label: both labels in one grid cell, the other with `visibility: hidden`, or `min-width` | a shorter label that says less |
| `state-size` | The same size in every state: `border: 2px solid transparent` that only changes color, `outline` or `box-shadow`; for a bold label, a hidden bold copy that holds the width | a transition on the size |
| `digit-size` | `font-variant-numeric: tabular-nums` (`tabular-nums`), plus `min-width` in `ch` when the number of digits changes | a monospaced font |
| `content-collapse` | Keep the old content while the new one loads (`aria-busy="true"`), then replace it | a spinner in place of the list |
| `scroll-lock` | `scrollbar-gutter: stable` on `html`, or padding of the scrollbar's width while locked | `overflow-y: scroll` on every page |

Content that arrives late is `unreserved-space`, under Data states.

## Accessibility

| Cause | Fix |
|---|---|
| `low-contrast` | Change the color at the token, to 4.5:1 for text (3:1 at 24px, or 18.66px bold). Checking one element's style hides the same token elsewhere |
| `contrast-review` | Text over an image or gradient: check by eye, or add a solid or scrim background behind it |

## Runtime

| Cause | Fix |
|---|---|
| `uncaught-error` | Handle the failure where the message says it is thrown. An uncaught error usually stops the rest of the screen from rendering |
| `hydration-mismatch` | Render the same markup on server and client: move browser-only values (dates, `window`, random ids) into an effect |
| `logged-error` | A `console.error` with no visible failure: read the message, it usually hides one |
