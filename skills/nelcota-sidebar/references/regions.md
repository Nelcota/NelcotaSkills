# Region recipes

CSS for each part of a sidebar or panel. Every value comes from the tokens in
SKILL.md. The panel beside an app rail uses these same recipes (with
`.panel-header` and `.panel-footer` for its bands), measured from
the panel's own start edge.

Every recipe uses logical properties (`padding-inline-start`,
`inset-inline-end`, `margin-inline-start`), so the same CSS mirrors itself for
right-to-left languages. In this file "start" is the left in English and the
right in Arabic or Hebrew. See "Right-to-left" at the end.

## Contents

- Column edges and dividers
- Header, footer and main top bar
- Rows
- Groups and the scroll area
- Rows with a count
- Trailing icon buttons
- Section headings
- Nested items
- Marks, swatches and avatars
- Icons
- Right-to-left

## Column edges and dividers

Draw the divider between columns with an inset shadow, not a border:

```css
.sidebar { box-shadow: inset calc(-1px * var(--sb-dir)) 0 0 var(--color-border); }
```

`--sb-dir` is `1` left-to-right and `-1` right-to-left (SKILL.md, Tokens), so
the line stays on the column's end edge in both.

A `1px` border takes layout width. With `box-sizing: border-box`, a 240px
sidebar then has 239px inside, so the right column lands at `215` instead of
`216`. In a 48px rail it is worse: a 32px square row no longer fits, and the
active pill turns into a 31 × 32 rectangle. The shadow draws the same line
without taking any width.

## Header, footer and main top bar

Every recipe assumes `box-sizing: border-box`. Without it, a header of
`height: var(--sb-band)` with `padding: var(--sb-pad)` grows to `64px` and
the bands stop matching.

```css
.sidebar,
.panel-inner { display: flex; flex-direction: column; height: 100%; }
:is(.sidebar-header, .sidebar-footer, .panel-header, .panel-footer) {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  height: var(--sb-band);
  padding: var(--sb-pad);
}
:is(.sidebar-header, .sidebar-footer, .panel-header, .panel-footer) > .nav-row { flex: 1; min-width: 0; }
.main-topbar { display: flex; align-items: center; height: var(--sb-band); padding-inline: var(--sb-pad); }
```

The header's content is one row tall (`band - 2 × pad = row`), so the
workspace switcher inside it, and the user row in the footer, are ordinary
rows: their marks land on the spine and their names on `textX`. They take the
free width, so their names truncate instead of pushing the buttons out. A divider under the header or the top bar is drawn inside that height
(`border-bottom` with border-box, or an inset shadow), so both bands keep the
same height. On desktop apps with window controls (traffic lights), the band
is also what keeps them vertically centered with the header.

## Rows

Nav rows and the workspace switcher:

```css
.nav-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--sb-gap);
  height: var(--sb-row);
  padding-inline: var(--sb-inset);
  padding-block: 0;
  border-radius: var(--sb-radius);
  white-space: nowrap;
}
.nav-row > .icon { display: grid; place-items: center; width: var(--sb-icon); height: var(--sb-icon); flex-shrink: 0; }
.nav-row > .label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.nav-row:focus-visible { outline: 2px solid var(--color-focus); outline-offset: -2px; }
```

Rows draw their focus ring inside the pill (`outline-offset: -2px`). Rows live
inside clipping boxes (the scroll area, a folding section, a closing panel),
and an inset ring is the only kind none of them can cut. Buttons outside
those boxes, in the header or the top bar, keep a normal ring.

## Groups and the scroll area

```css
.nav-scroll {
  flex: 1;
  min-height: 0;
  overflow-x: clip;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--sb-section);
  padding-block: max(0rem, calc(var(--sb-section) - var(--sb-pad)));
}
.nav-group { display: flex; flex-direction: column; gap: 0; padding-inline: var(--sb-pad); }
```

`flex: 1` with `min-height: 0` is what lets the list scroll between a fixed
header and footer; without `min-height: 0` it pushes the footer off screen
instead.

The block padding is `section - pad` because the header and the footer
already have `pad` inside them. The space from the header's row to the first
row, and from the last row to the footer's row, then equals `--sb-section`,
the same space as between two groups, at every density.

Never put `overflow: hidden` on the sidebar root: it cuts off tooltips and the
rings of header buttons. Render tooltips outside the scroll area (a portal,
`position: fixed`, the popover API or anchor positioning), or the clip cuts
them.

A classic scrollbar (Windows, Linux) takes width when the list overflows.
Keep it thin (`scrollbar-width: thin`) in the open column, and accept that
counts move in by its width while a long list overflows. Do not reserve the
space with `scrollbar-gutter: stable`: it moves the right column on every
list, long or short, and in a collapsed rail it leaves no room for a square
row. In a collapsed rail use `scrollbar-width: none`; the list still scrolls
with the wheel, touch and keyboard. Overlay scrollbars (macOS, phones) take
no width at all.

## Rows with a count

```css
.nav-row:has(.count) { padding-inline-end: calc(var(--sb-row) + var(--sb-gap)); }
.nav-row .count {
  position: absolute;
  top: 50%;
  inset-inline-end: calc(var(--sb-inset) + var(--sb-icon) / 2);   /* the right column */
  translate: calc(50% * var(--sb-dir)) -50%;                       /* centered on it, at any width */
  min-width: var(--sb-icon);
  max-width: var(--sb-row);   /* wider would stick out of the row's end */
  text-align: center;
  font-variant-numeric: tabular-nums;
}
```

The count is centered on the right column, so a plain `3`, a pill around `12`
and the chevrons and buttons above all share one line. A count may be up to
one row wide (`32px` at the defaults): its center is half a row from the
row's end, so anything wider is cut off by the row. The row's end padding
reserves that width plus the gap, so long labels truncate before the count
instead of running under it. Show `99+` past two digits.

## Trailing icon buttons

Search, compose, settings and collapse:

```css
.icon-button {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: var(--sb-row);
  height: var(--sb-row);
  border-radius: var(--sb-radius);
}
.icon-button > svg { width: var(--sb-icon); height: var(--sb-icon); }
```

A trailing button pushed to the end with `margin-inline-start: auto` inside a header with
`padding: var(--sb-pad)` centers on `width - spine`. The collapse button is the
exception. Anchor it to the header's end edge instead (see collapse.md), so
it also lands on the spine when the column collapses.

Several trailing buttons in one header (search and collapse, say) touch, like
rows: the outermost centers on `width - spine` and each next one sits one
`--sb-row` further toward the start. The collapse button takes the outermost place, since
it is the one that must survive the collapse. Because it is positioned
absolutely, the header reserves its place with
`padding-inline-end: calc(var(--sb-pad) + var(--sb-row))`; the other buttons, in
the flow, then stop right next to it instead of under it. They fade out with
the brand row. An action that must stay reachable while collapsed (search, compose)
belongs in a nav row at the top of the list instead, where it keeps its icon on
the spine. Do not move the collapse button to the footer to make room: it
would leave the band where the user expects it.

## Section headings

```css
.section-heading {
  display: flex;
  align-items: center;
  height: var(--sb-label);
  padding-inline-start: calc(var(--sb-inset) + var(--sb-nudge));
  padding-inline-end: var(--sb-inset);
  border-radius: var(--sb-radius);
}
:is(.section-heading, .nav-row, .nav-fold) .chevron {
  width: var(--sb-icon);
  height: var(--sb-icon);
  margin-inline-start: auto;
  flex-shrink: 0;
}
```

The heading text starts at the icon column's start edge. The `1px` nudge is
optical: a letter's side bearing makes text look further in than an icon's
hard edge. The chevron, pushed to the end, sits on the right column.

A heading that folds its group is a `<button>` with `aria-expanded` and
`aria-controls`. The rows fold with a grid track, which animates to and from
the rows' real height without measuring it in script:

```css
.fold {
  display: grid;
  grid-template-rows: 1fr;
  transition: grid-template-rows 200ms cubic-bezier(0.32, 0.72, 0, 1), opacity 200ms ease-out;
}
.fold > .fold-inner { min-height: 0; overflow: hidden; }
.fold[data-folded] { grid-template-rows: 0fr; opacity: 0; transition-duration: 150ms; }
:is(.section-heading, .nav-row, .nav-fold) .chevron { transition: rotate 200ms cubic-bezier(0.23, 1, 0.32, 1); }
:is(.section-heading, .nav-row, .nav-fold)[aria-expanded="false"] .chevron { rotate: calc(-90deg * var(--sb-dir)); }
```

Set `inert` on a folded `.fold`, so its rows cannot take focus while they are
hidden. Folding takes `150ms` and opening `200ms`: closing should get out of
the way faster than opening draws attention.

## Nested items

A row with children is a `<button aria-expanded>` that folds them with the
`.fold` recipe above, with its chevron on the right column. The children have
no icon of their own: their labels start at `textX`, under the parent's label,
and a thin line runs down the spine to show what they belong to.

```css
.nav-children { position: relative; }
.nav-children::before {
  content: "";
  position: absolute;
  inset-block: 0;
  inset-inline-start: calc(var(--sb-row) / 2 - 0.5px);   /* the spine, inside the group's padding */
  width: 1px;
  background: var(--color-border);
}
.nav-children .nav-row { padding-inline-start: calc(var(--sb-inset) + var(--sb-icon) + var(--sb-gap)); }
```

The children's rows keep `--sb-row`, so they touch like any rows and the
parent's pill and theirs stack into one column. Stop at one level: a second
level has no line left to align to and turns the sidebar into a file tree,
which is a different component (`role="tree"` with its own keyboard model).

### A row with children and a page of its own

"Reports" opens the reports page and also holds "Sales" and "Costs". One
button cannot do both, so it is a link and, on its right column, a small
button for the list:

```html
<div class="nav-parent">
  <a href="/reports" class="nav-row"><span class="icon">…</span><span class="label">Reports</span></a>
  <button type="button" class="nav-fold" aria-label="Reports list" aria-expanded="true" aria-controls="reports-fold">
    <svg class="chevron">…</svg>
  </button>
</div>
<div id="reports-fold" class="fold"><div class="fold-inner nav-children">…</div></div>
```

```css
.nav-parent { position: relative; }
.nav-parent > .nav-row { padding-inline-end: calc(var(--sb-row) + var(--sb-gap)); }
.nav-fold { position: absolute; inset-block: 0; inset-inline-end: 0; display: grid; place-items: center; width: var(--sb-row); padding: 0; }
.nav-fold .chevron { margin-inline-start: 0; }
```

**The click on the row leads to the page. Once in that page it folds and
unfolds the list.** There the link has nowhere to lead, and a click that does
nothing reads as broken: the row shows a chevron, and the row above it, with
children and no page, folds on every click.

```js
link.addEventListener('click', (event) => {
  const opensElsewhere = event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
  if (opensElsewhere || link.href !== location.href) return
  event.preventDefault()
  toggleList()
})
```

With a router, compare its current path with the row's, in the link's own click
or navigate handler. In a drawer, that click keeps the drawer open: it did not
lead anywhere. In a child's page the row is not in its own page, so it opens it.

When the sidebar collapses, children keep their place, so no row below them
moves. Their labels fade like any label, `.nav-children .nav-row` resets
`padding-inline` to `var(--sb-inset)` (see collapse.md) so the collapsed pills
do not overflow the rail, and the line stays on the spine; each row keeps its
name for the tooltip.

## Marks, swatches and avatars

All of these fill the `--sb-icon` column, so they share the spine and push the
label to exactly `textX`.

| Mark | Size | Radius | Text |
| --- | --- | --- | --- |
| Workspace monogram | `var(--sb-icon)` | `calc(var(--sb-icon) / 4)` | `calc(var(--sb-icon) * 0.625)`, `line-height: 1` |
| Color swatch | `calc(var(--sb-icon) * 0.875)`, centered in the column | `calc(var(--sb-icon) / 4)` | none |
| Color dot | `calc(var(--sb-icon) / 2)`, centered in the column | `50%` | none |
| Footer avatar | `var(--sb-icon)` | `50%` | initials at `calc(var(--sb-icon) * 0.5)`, `line-height: 1` |

Swatches and dots sit in the row's `.icon` box, which centers them, so they
need no margins of their own.

The footer's user row is a `.nav-row` with the avatar in its `.icon` box,
inside the footer's `padding: var(--sb-pad)`. Its name then starts at `textX` (`38`, `40` and `44` for rows of `28`, `32` and
`40`).

Initials stop being readable below about `10px`. When a column lists people
(direct messages, members) or the footer avatar shows initials, use photos or
raise `--sb-icon` to `1.25rem` for the whole column: initials become `10px`,
the inset shrinks to `6px`, and every rule still holds because everything is
derived. Set it on the shell, or on the column together with `--sb-inset`
(derived tokens computed on the shell keep the shell's values).

Do not make a labeled avatar larger than the icon. A centered 24px avatar
pushes the name 4px past `textX`. Do not pull the name back with a wrapper, a
transform or a negative margin either: it moves again as soon as a knob
changes. Bigger avatars belong in an app rail, where no label follows them
(see app-rail.md).

## Icons

Use one icon set, with the same stroke on every icon (`1.5px` at 16px), and
make the SVG fill the `--sb-icon` box. Mixed stroke weights make icons that
are perfectly aligned still look misaligned.

## Right-to-left

With `dir="rtl"` on the page (or any ancestor of the shell), the logical
properties above put the spine, the label edge and the right column on the
mirrored side without any extra rule. Only three things need `--sb-dir`,
because `translate`, `rotate` and `box-shadow` offsets are physical: the
count's centering, the folded chevron, and the divider. The badge and the rail's
divider (app-rail.md) and the drawer's slide (mobile.md) use it the same way.

Directional icons (back, forward, collapse arrows) flip with
`:dir(rtl) .icon-flip { scale: -1 1; }`. Icons that are not directional
(search, settings, a bell) never flip.
