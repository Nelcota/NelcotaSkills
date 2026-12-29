# Collapsing to an icon rail

Covers a sidebar that shrinks to its icons, and a panel beside an app rail that
closes. The rule for both: **only the width changes.** No icon leaves the
spine, no row moves vertically, and the collapse button ends on the spine.

## Contents

- Geometry
- CSS for a collapsing sidebar
- What happens to each part
- Motion
- Accessibility
- Remembering the state
- Keyboard shortcut
- Resizing the width
- Closing a panel beside an app rail
- Failure modes
- Checklist

## Geometry

With `P = --sb-pad` and `h = --sb-row`:

| Value | Formula | `h 28` | `h 32` | `h 40` |
| --- | --- | --- | --- | --- |
| Collapsed width | `h + 2P` (`--sb-rail`) | `44` | `48` | `56` |
| Spine, open or collapsed | `P + h / 2` | `22` | `24` | `28` |
| Collapsed row | `h × h` square | `28` | `32` | `40` |
| Collapse button center | `W - spine` → `spine` | `218 → 22` | `216 → 24` | `212 → 28` |

The collapsed row is a square whose start edge stays at `P`, so its center is
the spine and the active pill becomes a square around the icon. This only
works when rows are `width: 100%` of the scroll area and shrink with the
column. A fixed inner width keeps the pill wide and clipped.

## CSS for a collapsing sidebar

```css
.sidebar { width: var(--sidebar-width); transition: width 200ms cubic-bezier(0.23, 1, 0.32, 1); }
.sidebar[data-collapsed="true"] { width: var(--sb-rail); }

.sidebar .nav-scroll { overflow-x: clip; overflow-y: auto; }
.sidebar .nav-row { width: 100%; overflow-x: clip; white-space: nowrap; }
/* The count's reserved padding and nested indentation would make collapsed rows wider than h. */
.sidebar[data-collapsed="true"] .nav-row { padding-inline-end: var(--sb-inset); }
.sidebar[data-collapsed="true"] .nav-children .nav-row { padding-inline: var(--sb-inset); }
.sidebar[data-collapsed="true"] .nav-scroll { scrollbar-width: none; }

/* Header and footer clip their own overflow, so a fading name never spills over the main view. */
.sidebar-header,
.sidebar-footer { overflow-x: clip; }

.sidebar :is(.label, .count) { transition: opacity 150ms ease-out; }
.sidebar .nav-row .chevron { transition: opacity 150ms ease-out, rotate 200ms cubic-bezier(0.23, 1, 0.32, 1); }
.sidebar[data-collapsed="true"] :is(.label, .count, .nav-row .chevron) { opacity: 0; }

/* The count's dot: hidden while open, shown on the icon's corner while collapsed. */
/* Rows feed the badge recipe (app-rail.md) the color behind their icon. */
.sidebar .nav-row { --item-bg: var(--color-sidebar-bg); background: var(--item-bg); }
.sidebar .nav-row:hover { --item-bg: var(--color-hover); }
.sidebar .nav-row[aria-current="page"] { --item-bg: var(--color-active); }
.sidebar .nav-row .badge { opacity: 0; transition: opacity 150ms ease-out; }
.sidebar[data-collapsed="true"] .nav-row .badge { opacity: 1; }

.sidebar-header { position: relative; padding-inline-end: calc(var(--sb-pad) + var(--sb-row)); }
.sidebar-header .collapse-button {
  position: absolute;
  top: var(--sb-pad);
  inset-inline-start: calc(100% - var(--sb-pad) - var(--sb-row));
}
/* Whole controls fade, so the chevron keeps its own rotate transition (regions.md).
   visibility follows the fade: once it ends they leave the Tab order and take no clicks. */
.sidebar :is(.brand-row, .header-action, .section-heading, .nav-fold) { transition: opacity 150ms ease-out, visibility 150ms; }
.sidebar[data-collapsed="true"] :is(.brand-row, .header-action, .section-heading, .nav-fold) { opacity: 0; visibility: hidden; }

/* The shell, so the rule also reaches a panel animated by the shell's grid.
   !important: the transitions above are more specific than .app-shell *. */
@media (prefers-reduced-motion: reduce) {
  .app-shell, .app-shell * { transition: none !important; }
}
```

The collapse button is anchored to the header's end edge, and `100%` is the
header's current width. It rides the edge while the width animates and stops
on the spine when collapsed. Centering it in the rail with flexbox or
`margin: auto` makes it jump when the layout switches. The header's end
padding keeps its place free, so other header buttons (`.header-action`)
sit next to it, never under it.

The badge's position and ring come from the app rail recipe (app-rail.md,
"Counts on rail items"), which covers rows too: `--glyph` is the row's icon
size, so the dot lands on that icon's corner, and `--item-bg` keeps its ring
the color of the pill behind it. `overflow-x: clip` (instead of `overflow: hidden`)
keeps the horizontal label clipped while leaving the badge unclipped vertically.

## What happens to each part

- **Label:** fades in place and the width clips it. It never wraps and never
  slides.
- **Section heading:** keeps its height and fades as a whole, text and
  chevron together. If it left the layout, every row below it would jump up by
  `--sb-label`.
- **Count:** fades out and a dot fades in on the icon's top end corner.
  Leave the dot out when the count is zero or does not need attention.
- **Brand row and other header buttons:** fade out, because the collapse
  button lands where the monogram sits. `visibility` follows the fade, so a
  faded button cannot be reached with Tab or clicked. A folding section
  heading does the same: it keeps its height but is no longer a button. So does
  the small list button of a row that has a page (`.nav-fold`, regions.md).
- **Footer avatar:** stays, on the spine. The name fades like a label.
- **A control inside a row that must leave the layout** (a row action that
  would still take space): add `display: none` after the fade with
  `transition: opacity 150ms, display 150ms allow-discrete`, and
  `@starting-style { opacity: 0 }` for the way back in. Never do this to a
  row's label unless the row has an `aria-label`: the label is the row's
  accessible name.

## Motion

- **Width:** `200ms cubic-bezier(0.23, 1, 0.32, 1)`. This strong ease-out has
  covered about a third of the way after one frame (`16ms`), so the column answers
  the click at once. An ease-in-out idles first and then rushes, which reads
  as lag.
- **Closing:** labels start fading with the width and are gone by `150ms`,
  before the width lands at `200ms`.
- **Opening:** the width starts at once and labels fade in over `150ms` from
  the same moment.
- **Heavy main views:** if the main view is expensive to lay out (big tables,
  canvases, editors), animate the sidebar with `transform` over the content
  and resize the main view once at the end, instead of resizing it on every
  frame.
- **Reduced motion:** no transitions; jump to the final state.

## Accessibility

- Collapsed rows keep their accessible name. Use `aria-label` on the row or
  keep the label in the DOM (visually hidden after the fade), and show the
  name as a tooltip on hover and `:focus-visible`, placed as in app-rail.md.
- The collapse button has an `aria-label`, `aria-expanded` that matches the
  state, and `aria-controls` pointing at the sidebar.
- Focus stays on the collapse button after toggling.
- Focus rings and tooltips on the collapsed rail must not be clipped. Rows
  draw their ring inside the pill (regions.md), so the scroll area's clip
  cannot cut it, and tooltips render outside the scroll area. The collapse
  button sits `pad` from the header's edges, room enough for its outer ring
  inside the header's clip.

## Remembering the state

A sidebar the user collapsed stays collapsed after a reload, and shows it from
the very first frame. Transitions never run on a page's first style, so a
state that is in place before the first paint never animates. A state applied
after it always does: reading the saved value in a `useEffect`, `onMounted` or
`DOMContentLoaded` handler paints the sidebar open and then animates it shut on
every load.

Save it in the toggle's handler, the same function that sets `aria-expanded`,
and give it back to the first render:

- **HTML rendered per request on a server:** a cookie
  (`sidebar=collapsed; Path=/; Max-Age=31536000; SameSite=Lax`). The server
  reads it and sends the sidebar already collapsed.
- **Client-only app** (nothing on screen until the script renders): read
  `localStorage` synchronously for the initial state, for example
  `useState(() => localStorage.getItem('sidebar') === 'collapsed')`.
- **Static or prerendered HTML** (it paints before the app script runs): an
  inline script at the top of `<head>` puts the state on the root before
  anything is drawn, and every collapsed rule above matches either attribute.
  Write their selector as
  `.sidebar:is([data-collapsed="true"], :root[data-sidebar="collapsed"] .app-shell > *)`
  wherever the recipe says `.sidebar[data-collapsed="true"]` (`.app-shell > *`
  keeps the drawer's copy on a phone out of it):

```html
<script>
  try {
    if (localStorage.getItem('sidebar') === 'collapsed') document.documentElement.dataset.sidebar = 'collapsed'
    const width = Number(localStorage.getItem('sidebar-width')) // only with a resize handle
    if (width >= 192 && width <= 384) document.documentElement.style.setProperty('--sidebar-width-saved', `${width}px`)
  } catch {}
</script>
```

The toggle then keeps the root attribute, `data-collapsed`, `aria-expanded`
and the stored value in step, and the app reads the root attribute for its
initial state. (In a prerendered React page, `useSyncExternalStore` with an
open server snapshot lets React correct `aria-expanded` right after
hydration.) The `try` matters: storage throws in some private modes and
sandboxed frames, and the sidebar must still work.

A panel beside an app rail is remembered the same way: `data-panel="closed"`
on the shell, or on the root for a static page, with
`.app-shell:is([data-panel="closed"], :root[data-panel="closed"] *)`. On a phone the drawer always starts
closed, whatever the desktop state (mobile.md).

## Keyboard shortcut

Apps with keyboard shortcuts give the collapse one, because it is the action
people repeat most:

- `Ctrl+B` (`⌘B` on macOS) is the most familiar. In an app where people format
  text, that is Bold: use `Ctrl+\` (`⌘\`) instead. Never a shortcut the app
  already uses. Firefox opens its bookmarks sidebar on `Ctrl+B`;
  `preventDefault()` keeps the key for the app.
- The shortcut calls the same function as the button, so `aria-expanded`, the
  stored state and the animation all match. Focus stays where it was.
- Ignore it while an IME composes (`event.isComposing`), on key repeat, and when
  another handler has already taken it (`event.defaultPrevented`).
- Show it in the button's tooltip and in `aria-keyshortcuts`: `Meta+B` on
  macOS, `Control+B` elsewhere, set by the same test as the handler.

```js
const KEY = 'b' // or '\\' where Ctrl+B is Bold
const isMac = /Mac|iPhone|iPad/i.test(navigator.userAgent)
collapseButton.setAttribute('aria-keyshortcuts', `${isMac ? 'Meta' : 'Control'}+${KEY.toUpperCase()}`)
addEventListener('keydown', (event) => {
  const mod = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
  // AltGr reports Alt too: on many layouts it is the only way to type \.
  const alt = event.altKey && !event.getModifierState('AltGraph')
  if (!mod || alt || event.shiftKey || event.repeat || event.isComposing || event.defaultPrevented) return
  if (event.key.toLowerCase() !== KEY) return
  event.preventDefault()
  toggleSidebar()
})
```

Match on `event.key`, not `event.code`: `code` names the key's place on a US
keyboard, and `\` sits somewhere else on almost every other layout (as do the
letters on Dvorak).

## Resizing the width

A sidebar that people can widen has a handle on its end edge, and the
geometry needs nothing else: the spine and `textX` are measured from the
start edge and do not depend on the width, and the right column follows the
end edge.

```css
.sidebar,
.panel { position: relative; }
.resize-handle {
  position: absolute;
  inset-block: 0;
  inset-inline-end: 0;
  width: var(--sb-pad);
  cursor: col-resize;
  touch-action: none;
}
.resize-handle:is(:hover, :focus-visible, [data-dragging]) {
  background: linear-gradient(var(--color-focus), var(--color-focus)) center / 2px 100% no-repeat;
}
.app-shell[data-resizing],
.app-shell[data-resizing] * { transition: none !important; cursor: col-resize; user-select: none; }
.sidebar[data-collapsed="true"] .resize-handle { display: none; }
```

The handle sits inside the column, over the column's own end padding, so the
panel's `overflow: clip` cannot cut it and it never covers the main view's
scrollbar. Transitions stop while dragging, so the column follows the pointer
exactly instead of lagging `200ms` behind it.

```js
// column: the sidebar or the panel. name: the width it uses, 'sidebar-width' or 'panel-width'.
const makeResizable = (shell, column, handle, name) => {
  const MIN = 192 // 12rem
  const MAX = 384 // 24rem
  const dir = () => (getComputedStyle(shell).direction === 'rtl' ? -1 : 1)
  const save = (width) => {
    try { localStorage.setItem(name, String(width)) } catch {}
  }
  const setWidth = (px) => {
    const width = Math.min(MAX, Math.max(MIN, Math.round(px)))
    shell.style.setProperty(`--${name}`, `${width}px`)
    handle.setAttribute('aria-valuenow', String(width))
    return width
  }
  handle.setAttribute('aria-valuenow', String(Math.round(column.getBoundingClientRect().width)))
  handle.addEventListener('pointerdown', (down) => {
    if (down.button !== 0) return
    const start = column.getBoundingClientRect().width
    const sign = dir()
    let moved = false
    handle.setPointerCapture(down.pointerId)
    shell.dataset.resizing = ''
    handle.dataset.dragging = ''
    const move = (event) => {
      moved = true
      setWidth(start + (event.clientX - down.clientX) * sign)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('lostpointercapture', () => {
      handle.removeEventListener('pointermove', move)
      delete shell.dataset.resizing
      delete handle.dataset.dragging
      if (moved) save(Number(handle.getAttribute('aria-valuenow')))
    }, { once: true })
  })
  handle.addEventListener('keydown', (event) => {
    const now = Math.round(column.getBoundingClientRect().width)
    const next = { ArrowLeft: now - 16 * dir(), ArrowRight: now + 16 * dir(), Home: MIN, End: MAX }[event.key]
    if (next === undefined) return
    event.preventDefault() // Home and End would scroll the page
    save(setWidth(next))
  })
}
```

- The handle is `<div class="resize-handle" role="separator"
  aria-orientation="vertical" aria-valuemin="192" aria-valuemax="384"
  aria-valuenow="240" aria-label="..." tabindex="0">`, so a keyboard user can
  focus it and resize with the arrows.
- `setPointerCapture` keeps the drag alive when the pointer leaves the handle
  or the window; `touch-action: none` stops the page from scrolling under a
  finger dragging it.
- Remember the width like the collapsed state, and give it back before the
  first paint. The token block declares the width on the shell, which would
  override anything the head script puts on the root, so declare it as
  `--sidebar-width: var(--sidebar-width-saved, 15rem)` (and the same for
  `--panel-width`), and let the head script above set
  `--sidebar-width-saved`. A server can render that variable inline instead.
- Keep the width inside `12rem` to `24rem`. Narrower than that and labels
  truncate to nothing; wider and the sidebar takes the main view's room.

## Closing a panel beside an app rail

The same rules with one difference: the panel goes to `0` width and the app
rail stays. Animate the shell's `grid-template-columns` (app-rail.md) with the
same curve and duration. The panel's inner wrapper keeps `--panel-width`, so
its rows never reflow while the column narrows: they are clipped. Mark the
panel `inert` when the close starts and remove it when the open starts. Focus
rules are in app-rail.md.

## Failure modes

These are what a collapse usually gets wrong, and what to measure:

- Icons drift off the spine when collapsed (ending at `28` instead of `24`):
  the row padding or the scroll area's padding changes with the state.
- The collapse button jumps onto the spine at the end instead of riding the
  end edge all the way: it is centered with flexbox or `margin: auto` instead
  of anchored to the header's end edge.
- Rows jump up by `24px`: a section heading left the layout.
- The count disappears instead of becoming a dot.
- The active pill stays a rectangle: the rows have a fixed inner width, or a
  border eats a pixel of the rail.
- Every reload shows the sidebar open for a moment, then animates it shut: the
  saved state is read after the first paint.
- In right-to-left the collapse button ends on the wrong side: it is placed
  with `left` instead of `inset-inline-start`.

## Checklist

- [ ] Collapsed width equals `--sb-rail` for the current `--sb-row` (`44`, `48` or `56`).
- [ ] Every icon, the mark and the avatar stay on the spine on every frame.
- [ ] The collapse button ends centered on the spine.
- [ ] Collapsed rows are `h × h` squares centered on their icons.
- [ ] No row moves vertically; headings fade but keep their height.
- [ ] Labels fade in place, with no slide, and are clipped, not wrapped.
- [ ] Counts become a dot on the icon.
- [ ] The width uses `200ms cubic-bezier(0.23, 1, 0.32, 1)`; labels are gone by `150ms` on close and fade in from the start on open.
- [ ] Focus rings and tooltips on the collapsed rail are not clipped.
- [ ] A reload keeps the state and shows it from the first frame, with no motion.
- [ ] A shortcut, if there is one, goes through the same function as the button.
- [ ] A resize handle, if there is one, works with the keyboard, stops the transition while dragging, and its width survives a reload.
- [ ] Faded header buttons and section headings cannot be reached with Tab while collapsed.
- [ ] Under reduced motion nothing fades or slides: labels, counts and chevrons included.
