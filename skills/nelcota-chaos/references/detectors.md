# How breaks are measured

Every detector reads the rendered page: element boxes from
`getBoundingClientRect`, the glyphs of each text node from a `Range`,
computed styles, and nothing else. No screenshot comparison, no model, no
guess. The same page measured twice gives the same report.

The page is walked once per measurement, depth first, through open shadow
roots, skipping `display: none`, `content-visibility: hidden`, the audit's
own overlay, `[data-chaos-ignore]` and `--ignore` selectors. Up to 8000
elements; beyond that the report says `capped`.

## Contents

- [Overflow and clipping](#overflow-and-clipping)
- [Collisions](#collisions)
- [Controls and targets](#controls-and-targets)
- [Contrast](#contrast)
- [Data states](#data-states)
- [Layout shift](#layout-shift)
- [Jumps](#jumps)
- [Runtime errors](#runtime-errors)
- [From finding to cause](#from-finding-to-cause)

## Overflow and clipping

- **page-overflow** (critical): an element's right edge passes the viewport
  by more than 1px, its parent fits, and nothing between it and the page
  clips or scrolls. Fixed elements and anything inside an `overflow: auto`
  box are contained and skipped.
- **masked-overflow** (critical): the same, under `overflow-x: hidden` or
  `clip` on `html`, `body` or a wrapper at least 95% of the page wide.
- **clipped-text** (major): the glyphs of a text node pass the padding box of
  the nearest ancestor that hides overflow. Text with `text-overflow:
  ellipsis` (or `line-clamp` on the block axis) is exempt, unless it is
  critical: then **truncated-critical**. Visually hidden text (`sr-only`
  patterns) is ignored.
- **clipped-overlay** (major): an open popup whose box is cut by an ancestor
  that hides overflow (only ancestors that can clip it: its containing block
  and above), or that ends past the screen edge. Popups in the top layer
  cannot be cut and are skipped.

## Collisions

- **collision** (major): the visible ink of two unrelated elements overlaps
  by more than 2px, and by at least 40% of the smaller one's height (stacked
  lines with tight leading only touch). Ink is the union of a text's glyph
  boxes, cut to what its overflow ancestors leave visible, or the box of an
  image, icon or field.
- Deliberate layers are skipped: anything positioned, transformed, with a
  negative margin, `pointer-events: none`, `aria-hidden`, a dialog, menu,
  listbox, tooltip or popover between the two elements and their common
  ancestor. A badge over its button is not a collision.

## Controls and targets

- **wrapped-control** (major): a button, link, tab or badge whose label takes
  two lines or more. Card-like controls with several blocks inside are
  skipped.
- **split-word** (major): a word cut in half, such as "R$" drawn as "R" over
  "$". Reported when CSS allows a break inside words (`overflow-wrap`,
  `word-break`) and the word has 4 characters or fewer, fits the width of its
  own box, or fits an even share of the flex row that squeezed it. Also when a
  prefix or suffix of up to 6 characters beside a field takes two lines. Not
  reported: emails, URLs and tokens (20 characters or more), a word wider
  than its box, breaks at a hyphen or slash, Chinese, Japanese and Thai, code,
  and part of a word marked by another element.
- **small-target** (major, widths under 768px): a control smaller than
  24×24px whose 24px circle reaches another target (WCAG 2.5.8, AA). Inline
  links in a sentence and checkboxes or radios with a `<label>` are exempt.

## Contrast

- **low-contrast** (major, baseline only): text against the background
  behind it, blended through every translucent layer and the element's
  effective opacity, below 4.5:1, or 3:1 for large text (24px, or 18.66px
  bold). The ratio is floored to two decimals, so 4.499 fails.
- Colors Chrome returns as `oklch()`, `lab()` or `color()` are converted
  through a canvas.
- Text over a `background-image` or gradient is reported as **low-contrast**
  (warning, cause `contrast-review`). Disabled controls (and text inside
  them), visually hidden text (`sr-only`), `aria-hidden` text and text with a
  `text-shadow` halo are exempt.

## Data states

- **blank-empty-state** (major, `empty`): the baseline remembers each
  repeated collection (rows, list items, cards) and the text of the section
  around it. When the list comes back empty, the section must show some text
  it did not have before; loading messages do not count. Every text of the
  baseline counts as known, however long (a long one is kept by its length
  and a hash).
- **silent-error** (major, `error`, `offline`): data requests failed and the
  page shows no new text and no `role="alert"`.
- **stuck-loading** (major, `error`, `offline`): 3s after the failure,
  something still says it is loading: `aria-busy="true"`, a
  `role="progressbar"` without `aria-valuenow` or a `<progress>` without a
  value (a bar with a value shows how far something got, not a load), a
  spinner, skeleton or loader class, or a "Loading…" text.
- **white-screen** (critical): no visible text in `main` (or the body).
- **bad-text** (major): a visible text shows `undefined`, `null`, `NaN`,
  `[object Object]` or `Invalid Date` as a word.
- **broken-image** (major): an image that failed (`complete` with no natural
  width) and is still shown.
- **double-submit** (major, `double-click`): one double click on a `clicks`
  selector sent two writes or more to the same endpoint (method and URL
  without the query). One write each to two endpoints, such as the payment
  and an analytics beacon, is one click handled once.

## Layout shift

- **layout-shift** (warning above 0.1, major above 0.25, `baseline` and
  `slow`): the worst session window of `layout-shift` entries (gaps under
  1s, 5s at most), without shifts after user input, as Core Web Vitals
  computes CLS. The element named is the one that moved most.

## Jumps

- **jump** (`jumps`): an element whose two edges went the same way between two
  frames. One that grew in place did not move; one that moved by a transform,
  or that is fixed to the screen, is skipped.
- What pushed it: from the element up to the highest box that moved with it,
  then across to the sibling that appeared, left or changed size there, then
  down to the innermost box that explains it. No such sibling, and no change
  in the container's own border or padding: nothing is reported.
- **major** when a click aimed at the middle of a control would miss it, a
  message pushes a control, a label pushes its neighbour, a list empties and
  fills again, or the page steps sideways behind a dialog. The rest is a
  **warning**.
- The audit's browser has no scrollbar. For `scroll-lock` the page is told
  there is one of 15px while the button is pressed: a page that stops
  scrolling with neither `scrollbar-gutter: stable` nor padding that makes up
  for it is reported.

This is not CLS, which leaves out what moves within half a second of a click.

## Runtime errors

Read from the DevTools Protocol for the whole run, page load included:

- **runtime-error** (critical): an uncaught exception or rejection.
- **hydration** (critical): a message about a hydration mismatch.
- **console-error** (warning): a `console.error`. Not reported in `error`,
  `offline` and `media`, where failures are the point.

Messages are grouped with their numbers and URLs stripped, so the same error
in forty rows is one group.

## From finding to cause

Each finding is traced to a cause from computed styles, walking up from the
broken element:

1. **Width**: if the parent is a flex row, the item that cannot shrink (the
   widest with `min-width: auto`); if a line inside it cannot break
   (`white-space: nowrap`, set on the highest box that has it), that is the
   cause; a toolbar of controls is `no-wrap-row`. If the parent is a grid,
   the track. Otherwise the element itself: a long word, a fixed width, an
   absolute position, a table.
2. **Height**: the nearest box, up to three levels, that grows when its
   `height` and `max-height` are released for a moment.
3. **Collisions**: the element whose ink leaves its own box; else the
   innermost box that is wider than its parent; else the grid that overlaps
   them.

The CLI then asks Chrome which CSS rule sets that property on that element
(`CSS.getMatchedStylesForNode`) and reports the selector, the declaration
and its `file:line` (Vite's served CSS maps back to the source file). When
no rule sets it (`min-width: auto` is the default), `at` is the last rule
that styles the element: where to add the fix. Universal resets are never
named.

Findings with the same cause kind and the same element signature (tag and
stable classes, three levels up) are one group, across elements, runs and
viewports.
