# How each axis is measured

## Contents

- Ink, not boxes
- Groups and the truth
- Column axes: icon-x, label-x, label-end, trail-x
- Row axis: center-y
- Box axis: box-center and optical
- Regions
- Root cause
- Fix level
- Known limits

## Ink, not boxes

- **SVG icons**: the union of `getBBox()` of every drawn shape, grown by half
  the stroke width, projected to the screen with `getScreenCTM()` and clipped
  to the `<svg>` box. That is where the strokes actually are, not the 24px
  frame.
- **Visual weight**: the centroid of each shape's outline (sampled with
  `getPointAtLength`), weighted by area. A triangle's weight sits a third of
  the way in from its flat side, which is why a play icon looks off-center
  when its box is centered.
- **Text**: the client rects of the text nodes give the left and right edge
  of the first and last letter. The cap height and baseline come from the
  font's own metrics (canvas `measureText`, read at 200px and scaled, since
  browsers round them to whole pixels at text sizes).
- **Icon fonts and masks**: an empty element named like an icon
  (`data-icon`, or a class such as `icon`, `nav-icon` or `icon-search`)
  counts by its content box.
- **Shadow DOM**: the walk follows open shadow roots and slots. Closed
  shadow roots cannot be measured.
- **What is shown**: hidden elements (`display: none`, `visibility: hidden`,
  zero opacity, screen-reader-only) and the content of a box with no height
  or width that clips its overflow (a collapsed accordion, `height: 0;
  overflow: hidden`) are not measured. The words of a `display: contents`
  element are.
- **Lines of text**: counted from the element's own words, one band per line,
  so a bold number or a code span of another size on the same line never
  makes a one-line label read as two.

## Groups and the truth

Samples of one axis in one region that sit within `subpixel` (0.75px) of
each other form a bin: they are on the same line. Lines start at the
largest bins. A smaller bin less than `window` (6px) from a line deviates
from it and joins its group; a bin `window` or more from every line is a line
of its own, such as a deliberate indent (a sub-item at +6px or +16px), and
is never compared with the others. Inside a `<table>`, each column uses a
minimum window of 12px (`Math.max(window, 12)`), so a table header padded
apart from its cells is still caught as a miss rather than split into a
separate column. A cell's column counts the cells above it that span
rows (`rowspan`) and the cells beside it that span columns. Because groups
grow around the shared values, a stray value on one side of a column never
splits off a near miss on the other.

A line is read top to bottom, so a group also ends where something drawn
across it (text, a card, a picture or a video that starts before the line
and ends past it) sits in a gap of more than 96px between two members, such
as the heading and cards of the next section of a page: the members above
and below are judged apart, each needing its own majority. Indented content,
which never reaches the line, and empty space do not end it, so the lines of
a code block or a footer pinned to the bottom of a sidebar are still
compared with what is above them. Table columns are never split. Groups of
fewer than three members are not judged.

The truth of a group is the median of its largest bin. If two bins tie, or the largest
bin has one member, the group is **ambiguous**: counted in `sum.ambiguous`
and not judged, because there is no majority to trust.

Each member's delta is its value minus the truth: positive means right (or
down), negative left (or up).

## Column axes

- `icon-x`: the center of each icon's frame (the svg, img or icon element).
  The frame, not the ink, so icons with different artwork still line up by
  where the designer put them.
- `label-x`: the left edge of the first letter. For a pill or chip with a
  visible background or border, the box edge instead, because the box is
  what the eye reads: an inline box, or a one-line item of a flex or grid
  row narrower than the row. A label that opens with a bold word or a link
  starts at that word.
- `label-x` of a fill: a one-line box with a fill, gradient, border or shadow
  (its own, or a layer as large as it) whose first word or icon is on the line of a field,
  card or panel while the box starts before it, whatever the distance. The
  row's negative margin put the words on the line, and the chosen state
  shows the fill. It needs three members on the line, the field or card
  included. Not judged: the rows of a menu or list, a band wider than the
  column on both sides, a highlight inside a sentence, a fill of the same
  color as what is behind it, and a fill whose
  nearest box above or below starts where the fill does. Only the start side
  is checked.
- `label-x` beside an avatar: initials or a step number in a box that keeps
  its width stand where an icon would, so the names after them are a column. A
  pill that hugs its text does not: what follows it is not one.
- `label-end`: the right edge of right-aligned or end-aligned text, without
  the space `letter-spacing` adds after the last letter.
- `trail-x`: the right edge of the child drawn last in a row (rightmost, or
  leftmost in right-to-left text, so a `row-reverse` row is read as drawn)
  when it is pushed away from the rest (`justify-content: space-between`, a growing sibling, or
  a gap of 16px or more). Icons and text inside a trailing item are not also
  counted on `icon-x` or `label-x`. Start-aligned text that wraps is never
  trailing: it ends where its words do, a ragged edge rather than a line. A
  wrapper with no visible box is measured by the last thing it draws at its
  end, so a badge pushed in by its own margin is caught; a button or link keeps
  its own edge.

Centered text is skipped: its edges move with its length. That includes text
centered by flex or grid (`justify-content: center` on a button or tab), found
by its ink sitting in the middle of a wider content box, or, for a label in
its own element (`<a class="button"><span>Save</span></a>`), by everything
its flex or grid parent holds sitting in the middle of the parent. Inline text inside a
sentence, such as a link or a bold word, is skipped too: it starts wherever
the words before it end.

In right-to-left text, `start` hangs from the right edge, so those labels are
checked on `label-end`, and trailing items sit on the left.

A card filled edge to edge by a table shares the table's inset: its other
labels (a title above, a footer below) are compared with the first column. A
table set inside the card's own padding is not compared with them.

## Row axis: center-y

In a flex row (row direction, at most 96px tall, two or more children — or one
icon child paired with direct text like `<button><svg/>Save</button>`), an
icon-only child followed within 24px by a text-only child. The icon frame's
vertical center is compared with the middle of the label's cap height (cap
top to baseline), which is where the eye puts the middle of a word. A label
of more than one line (wrapped, or a title over a description) in a
top-aligned row is skipped: `start`, `baseline`, or the default stretch,
which leaves an icon of fixed height at the top.

There is no group here: the comparison is between the two, so the truth is
the label. Rows whose difference comes from the font alone, with no CSS
difference against an aligned row, get the `text-box` hint instead of a
cause.

In a flex row or grid, a button (or a second field) is also compared with the
one-line field beside it. Each child of the row counts when it holds exactly one
control with a visible box; a textarea, a checkbox and a toolbar do not. Their
tops, middles or bottoms may line up, and the closest of the three is the
delta. The reference is the control most of the others agree with, a field
before a button.

## Box axis: box-center and optical

A square element up to 64px with a visible background or border and exactly
one svg or img: a button, avatar or tile. First the icon frame is checked
against the box's center. If the frame is centered, the ink is checked:

- ink and centroid both off center: `miss` or `warn`, cause `artwork`
  (the drawing itself is off; fix the SVG or its viewBox);
- ink off center but centroid centered: `optical`, deliberate compensation.

An icon hidden in its box (the check of an unchosen swatch) is not counted;
the box is checked only when exactly one icon in it is shown. When the frame
is off, the cause is the box's uneven padding, else the icon's uneven
margins, else the alignment that should center it but does not
(`justify-content`/`align-items` in flex; `justify-items`/`align-items` in
grid, which also centers by `place-content` or the icon's own
`justify-self`/`align-self`). A box that already centers its icon is never
blamed for it.

## Regions

Peers are only compared inside the same region, so a table column is never
measured against the sidebar. A region is the nearest isolating ancestor (a
table, dialog, popover, menu, listbox, grid, or a floating popper wrapper),
else the outermost landmark (aside, nav, header, footer, main, or their
roles), else the page.

## Root cause

For each deviant, a reference is picked from the peers that are on the
truth: the one whose ancestors share the most signatures (tag plus stable
classes, ignoring state classes like `is-active`) over four levels.

The ancestor chains of deviant and reference are paired level by level, and
for each level the properties that can move that axis are compared:

- on the element itself: its margin, padding and border on the measured
  side, `left`/`right`, `text-indent` for labels, and `width` for icons;
- on its parent: padding, border, margin and `column-gap` on that side, plus
  `width` and `justify-content` for icons;
- higher up: the same side properties as the parent, without width;
- side siblings, when an earlier sibling's width or margin pushes the element;
- vertically (`center-y`, `box-center`): padding, margin, height,
  line-height, `top`, `align-items`, `align-self` and `vertical-align`.

The first difference that moves the element the same way, by the same
amount, is the cause: a larger `padding-left` can only explain a shift to the
right, a larger `margin-right` only one to the left. Twice the delta also
counts for centered things (icons, rows, sizes), where a difference moves
the center by half. A difference that pushes the other way is never
reported, not even as a partial cause. Wrappers that exist on one side only are compared as
totals, so a padding both sides share cancels out. An offset of `auto` counts as `0px`, so `left: 0` against `left: auto` is no
difference. If nothing matches the delta exactly, the cause is reported with
`partial: true`: an alignment keyword that differs (`align-items`,
`align-self`, `justify-content`, `vertical-align`) first, since it moves the
element by an amount no length says; else the largest difference that pushes
the right way; else any other keyword that differs.

For `center-y` without an aligned reference row, the cause is looked for in
`align-items`, `align-self` and the inline svg's `vertical-align`.

Through the CLI, the culprit element is then looked up with the DevTools
protocol (`CSS.getMatchedStylesForNode`) to find the winning declaration:
inline style first, else the last author rule that sets the property or one
of its shorthands. That gives `rule`, `css`, `at` (file and line, including
Vite's served CSS) and `token` (the `var()` behind that side).

When no style explains a deviation, the report looks for an empty element
inside the deviant or beside it: an empty error message or badge still takes
its flex or grid gap, and an empty inline box the space after it. The `hint`
names it.

## Fix level

- `token`: the declaration uses a token whose own value is off the spacing
  scale.
- `component`: the culprit is a state or variant class, or every instance of
  the component has the same value.
- `container`: the culprit has no peer with the same signature.
- `local`: one instance differs from its siblings.

The spacing scale is the base (8, 4 or 2) that best divides the `:root`
spacing tokens (`--space-*`, `--spacing-*`, gaps and paddings; never letter,
word or line spacing), or the paddings and gaps actually used when there are
no tokens. Tailwind's `--spacing` is the base itself when it is 8px or less;
a larger `--spacing` is some project's own gap and counts as one more token.

## Known limits

- Only what is rendered at the moment of the run is measured. Menus,
  dialogs and hover states need a scenario.
- Canvas, WebGL, images of text and closed shadow roots are opaque.
- Rotated or skewed icons are measured by their projected bounding box.
- A button with no visible box beside a field, and controls 6px or more apart,
  are not judged.
- Elements in different stacking contexts that only line up by accident
  (an overlay over a table) are not peers unless they share a region.
