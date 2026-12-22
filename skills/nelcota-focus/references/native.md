# Native fixes

Prefer markup the browser understands over scripts that imitate it. The
browser gets focus, Esc, inertness and the accessibility tree right on every
platform, and keeps getting them right as platforms change. Support notes are
as of late 2026; check the current status before relying on a newer feature.

## Contents

- [Focus ring](#focus-ring)
- [Modal dialog](#modal-dialog)
- [Menu and popover](#menu-and-popover)
- [Arrow keys in a group](#arrow-keys-in-a-group)
- [Closed panels](#closed-panels)
- [Removed items](#removed-items)
- [Pinned bars](#pinned-bars)
- [Tab order](#tab-order)
- [React and other frameworks](#react-and-other-frameworks)

## Focus ring

```css
:focus-visible {
  outline: 2px solid var(--focus-ring, currentColor);
  outline-offset: 2px;
}
```

- `:focus-visible` shows the ring for the keyboard and hides it after a mouse
  click: there is no reason left for `:focus { outline: none }`.
- Use `outline`, not `box-shadow`: Windows forced colors mode keeps outlines
  and drops shadows.
- Over a dark band, give the ring a color that shows there.

## Modal dialog

```html
<button type="button" command="show-modal" commandfor="confirm">Excluir</button>

<dialog id="confirm" closedby="any" aria-labelledby="confirm-title">
  <h2 id="confirm-title">Excluir projeto?</h2>
  <form method="dialog">
    <button value="cancel" autofocus>Cancelar</button>
    <button value="delete">Excluir</button>
  </form>
</dialog>
```

`showModal()`, which `command="show-modal"` calls, makes the rest of the page
inert, moves focus in (to `autofocus`, else the first focusable element), puts
the dialog in the top layer with a `::backdrop`, closes it on Esc and the
mobile back gesture, and returns focus to the opener.

- Do not add `role="dialog"`, `aria-modal`, a focus trap, `inert` toggling or
  an Esc handler: they are already there, and a second copy fights the first.
- `closedby="any"` adds click outside; `"none"` leaves closing to your code (an
  unsaved form). Where `closedby` is missing, Esc still closes the modal, so a
  guard for unsaved changes belongs in the `cancel` event.
- Invoker commands (`command`, `commandfor`) are Baseline since late 2025. For
  older targets keep the markup and load a polyfill only when
  `!('commandForElement' in HTMLButtonElement.prototype)`.

## Menu and popover

```html
<button type="button" aria-haspopup="menu" commandfor="account" command="toggle-popover">Conta</button>

<div id="account" popover>
  <div role="menu" focusgroup="menu nomemory" aria-labelledby="account-button">
    <button type="button" role="menuitem" autofocus>Perfil</button>
    <button type="button" role="menuitem">Sair</button>
  </div>
</div>
```

- `popover` (auto) closes on Esc and click outside, closes other auto popovers,
  and returns focus to the invoker when focus was inside.
- `autofocus` on the first item moves focus in when it opens.
- Put `focusgroup` on an element inside the popover, not on the popover itself.
- Position it with anchor positioning (`anchor-name`, `position-anchor`,
  `position-area`), not with script.

## Arrow keys in a group

`focusgroup` gives a toolbar, a menu or a tab list one tab stop and arrow key
movement, with Home and End, natively. It ships in Chromium, not yet
everywhere: detect it and load a roving-tabindex fallback only where it is
missing.

```js
if (!('focusGroup' in HTMLElement.prototype)) {
  // roving tabindex: tabindex="0" on the active item, "-1" on the rest,
  // ArrowUp/ArrowDown/Home/End move focus, focusin moves the 0.
}
```

Never run the fallback next to the native behavior, and never add arrow keys to
plain page content: arrows scroll the page there.

## Closed panels

A drawer slid off screen, a collapsed sidebar or a hidden tab panel keeps its
links in the tab order unless it is taken out:

- `inert` on the closed panel, removed when it opens. Content stays rendered
  for the slide animation and leaves the tab order and the accessibility tree.
- Or `hidden` / `display: none` when there is no animation.
- Or make it a popover or a `<dialog>`, which are closed until opened.
- `visibility: hidden` also works and can be transitioned.

## Removed items

No native feature moves focus when the focused element leaves the page. Pick the
place before removing, and focus it after:

```js
// message: <p role="status">, always in the page
const removeItem = (item, message) => {
  const near = item.nextElementSibling ?? item.previousElementSibling
  const title = item.closest('section').querySelector('h2') // <h2 tabindex="-1">

  item.remove()
  ;(near?.querySelector('.remove') ?? title).focus()
  message.textContent = 'Item removido'
}

// The keydown handler of every remove button. Focus lands on the next one, so without
// this, holding Enter removes one item after another.
const ignoreHeldEnter = (event) => {
  if (event.repeat && event.key === 'Enter') event.preventDefault()
}
```

- Next item first, then the previous one, then the heading or the empty message.
  Give that one `tabindex="-1"`: script can focus it, Tab skips it.
- Give each button the name of its item (`aria-label="Remover Caneca"`), so what
  is read on arrival says where the person is.
- When the list is drawn again from data (`innerHTML`, `replaceChildren`), the
  neighbor is a new element: keep its id or position and look it up after drawing.
- After a confirming `<dialog>`, focus the neighbor after `close()`, which first
  returns focus to the button that is about to leave.
- When a request comes first, move focus only once the item is really gone, and
  not if the person has moved on (`document.activeElement` is no longer in it).
- A pressed button that is drawn again (a quantity) needs the same care: update
  its text in place, or focus its replacement.
- In React, stable `key`s keep the other rows' elements. Focus the neighbor's ref
  in the handler after `flushSync`, or in a layout effect.

## Pinned bars

```css
html { scroll-padding-top: 72px; scroll-padding-bottom: 88px; }
body { padding-bottom: 80px; } /* room under a fixed bottom bar */
```

`scroll-padding` keeps focus moves (and anchor links) clear of a sticky header
or a bottom bar. Under a bottom bar the end of the page also needs padding, or
its last elements cannot scroll above the bar at all.

## Tab order

The tab order is the DOM order. Put elements in the DOM in the order they are
seen; do not reorder them with `order`, `flex-direction: row-reverse`, explicit
grid placement or `tabindex` above 0. `reading-flow` on a flex or grid
container makes Chromium follow the visual order, but only there: it is an
extra on top of a sensible DOM order, never the fix.

## React and other frameworks

- New attributes pass through JSX as written: `commandfor`, `command`,
  `closedby`, `focusgroup`, `popover`, `inert`. If the types do not know them
  yet, spread them (`{...{ commandfor: 'confirm' }}`) rather than drop them.
- Generate ids with `useId()` for `commandfor` and `aria-labelledby`.
- A `<dialog>` opened from state calls `ref.current.showModal()`; keep the
  open state in sync from its `close` event instead of reimplementing focus.
- Do not remove the native element for a component library's div-based modal
  to fix a finding: replace the div with `<dialog>` inside the component.
