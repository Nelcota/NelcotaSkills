# How each check is measured

## Contents

- [The two captures](#the-two-captures)
- [Whose ink it is](#whose-ink-it-is)
- [Text](#text)
- [Text over an image](#text-over-an-image)
- [Placeholders and field values](#placeholders-and-field-values)
- [Icons](#icons)
- [Field edges](#field-edges)
- [What is skipped](#what-is-skipped)
- [Where the cause comes from](#where-the-cause-comes-from)
- [Limits](#limits)

## The two captures

For each screen the audit finishes every entrance animation, pauses endless
ones and videos, then captures the viewport twice at one image pixel per CSS
pixel:

1. **drawn**: the page as it is.
2. **bare**: the same page with `-webkit-text-fill-color: transparent` on every
   element and `::placeholder`, `opacity: 0` on the icons of icon-only
   controls, and no background on `background-clip: text` elements.

Only paint changes, never layout, so the two line up pixel for pixel. Inside an
element's text boxes, every pixel that differs by more than a channel sum of 30
is **ink**: a glyph pixel. The bare pixel at the same spot is the background the
glyph sits on, whatever painted it: a color, an image, a gradient, a blurred
layer, a translucent overlay, the shadow of the text itself.

A failing variable background on shadowed text is labeled `text-shadow`.
Text shadows are kept in the bare capture: a halo behind the letters is part of
the background that makes them readable.

The page's CSP is bypassed for the audit tab only (`Page.setBypassCSP`), since
both the freeze and the bare capture are `<style>` elements.

The page is scrolled by three quarters of a screen at a time, so a line under a
sticky header on one screen is clear on the next. Then the areas that scroll on
their own are scrolled the same way, taking turns. Elements are measured the
first time they are wholly in view.

## Whose ink it is

The bare capture hides every glyph at once, so where two elements share an area
the ink belongs to both: the words of a cookie bar would be read as the
paragraph under it. Before judging, the audit asks who is there:

- **Painted over.** The browser lists the layers at five points of each line
  (and at the middle of each side of a field). A layer counts when it is not
  related to the element and paints something there: a background, an image, a
  blur, the backdrop of an open modal. A link stretched over its card paints
  nothing and does not count. Lines that are clear are read alone; an element
  with every point covered is `covered`, and is tried again on the next screens.
- **Shared.** An element whose boxes meet the text, field or icon of another one
  gets a capture where only its own glyphs are hidden. The difference is its own
  ink, and only that is judged. Elements that do not touch share one capture.

A layer the mouse goes through (`pointer-events: none`) is not in the browser's
list: its words are still told apart, but text under its tint is judged as if
the tint were part of the background.

## Text

The text color comes from CSS (`-webkit-text-fill-color` when set, else
`color`), converted to sRGB by a canvas for `oklch()`, `lab()` and `color()`,
with the `opacity` of every ancestor multiplied into its alpha. Each ink pixel
is judged as that color composited over its own background, so antialiased
edges, half glyph and half background, never drag the number down.

The ratio is the WCAG 2 contrast ratio, never rounded: 4.499:1 fails 4.5:1.
The report cuts it to two decimals.

Large text is 24px, or 18.66px at weight 700 and up. It needs 3:1 (4.5:1 at
AAA); all other text needs 4.5:1 (7:1 at AAA).

Gradient text, `mix-blend-mode` and `filter` have no single color: their ink is
read from the pixels, using the strongest quarter of the ink (the glyph cores)
against the bare background.

## Text over an image

When the background under one element varies (its darkest and lightest tenth
differ by more than 1.25:1) the element is `text-on-image`, and the reading is
the ratio of its **hardest tenth**: the tenth of the glyph pixels with the
least contrast. Under 10% failing but at least 2% is a `warn`: a few letters on
a light or dark patch.

The fix is a scrim: the lightest black (for light text) or white (for dark
text) veil, in 5% steps, that lifts the hardest tenth over the need.

## Placeholders and field values

A field that has a value is read in its content box (inside padding and
border) with the field's `color`. An empty field with a `placeholder` is read
with the color of `::placeholder`. Both need what text of that size needs. A
`<select>` is read with the text of its chosen option.

## Icons

Only the pictures of controls with no words: links, buttons, `role="button"`
and `summary` whose only content is an `<svg>` or a small `<img>` (64px at
most, since a larger one is usually artwork: the report counts what it left out
as `large`), and buttons whose text is an icon font (private use area). Their ink is
read from pixels and needs 3:1 (WCAG 1.4.11). Icons next to a visible label
add nothing a reader needs, so they are not judged.

## Field edges

Inputs, selects and textareas (not checkboxes, radios, buttons, ranges or
color and file inputs). Each border side with a width is judged as its CSS
color over the median of a 3px band just outside that side. The fill is judged
as the median of a band just inside the border against the median of the band
around the field. The best of these needs 3:1: one visible edge is enough.

## What is skipped

- Disabled controls and their text, `aria-disabled="true"` and `inert`
  content: WCAG exempts inactive components.
- Screen-reader-only text: a box of a pixel or less that clips, or a
  `clip-path: inset(50%)` / `clip: rect(0 0 0 0)` anywhere above it.
- Text in `<script>`, `<style>`, `<template>` and `<option>`. Text drawn in an
  inline `<svg>` (the labels of a chart) is measured by its `fill`; letters in
  the icon of a control count as part of the icon.
- Elements not drawn (`checkVisibility` with opacity and visibility).
- Elements something is painted over, and ink-free ones. They are counted as
  `covered`, not judged.

## Where the cause comes from

For each failing element the audit asks the browser's CSS domain for the
matched rules (`CSS.getMatchedStylesForNode`), on the field's user-agent shadow
node for a placeholder. It walks the element's own rules and then each
ancestor's (for inherited properties), and takes the declaration that wins the
cascade for the property that paints the color: `-webkit-text-fill-color`,
then `color`; `fill`, `stroke`, `color` for icons; the border longhands and
shorthands of the side that was read for a field, or its `background`. Gradient
text reports its `background-image`. A `var(--name)` in the winning value is
the token. Faded text reports the `opacity` instead.

Findings group by token when there is one, so every rule that reads
`--text-muted` is one finding with one value that passes on all of their
backgrounds.

## Limits

- Only states a click opens can be reached, with `--open` and `--expect`; hover,
  focus, drag and typed states are not. Selectors do not reach into shadow
  roots. Every run loads the page again, `--cdp` included.
- Dark means `prefers-color-scheme: dark`. A theme set by a class or an
  attribute may ignore it: open it with `--open '#theme-toggle' --expect
  'html.dark'`. "Looks the same as light" is decided on the first screen.
- Images in `<img>` over 64px are counted for visual review. Inline SVGs are measured at any size.
- Text inside images and canvas is not text to the browser: check it by eye.
- Color alone to convey meaning (WCAG 1.4.1) and APCA are not checked.
- Only the first `--max-screens` screens (8 by default) are read, the areas with
  a scroll of their own (a side menu, a table, a dialog) counted in. `notes` in
  the report says how many were left.
- What is inside an iframe is not read, and `notes` says so: audit its address.
- A huge `font-size` text whose single glyph spans most of a screen can be
  read only where wholly in view.
