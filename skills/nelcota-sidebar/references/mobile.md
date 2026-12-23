# Phones and touch screens

On a phone there is no room for a column beside the content. The sidebar
becomes a **drawer**: a modal dialog on the start edge, over a dimmed backdrop,
opened from a menu button in the top bar. Inside, it is the same sidebar built
from the same tokens, so every rule of SKILL.md still holds.

## Contents

- When it becomes a drawer
- Markup
- CSS
- Opening and closing
- Touch sizes
- An app rail with a panel
- Checklist

## When it becomes a drawer

Below `48rem` (768px) the columns leave the layout and the drawer takes over.
Use the app's own breakpoint if it has one. Between `48rem` and `64rem` a
sidebar that can collapse may start collapsed, so the main view keeps its room.

The drawer always starts closed, whatever the desktop state, and closes again
on every navigation: on a phone it is a way to get somewhere, not a place to
stay.

## Markup

```html
<div class="app-shell">
  <nav class="sidebar" aria-label="Navigation">…</nav>
  <main>
    <header class="main-topbar">
      <button class="icon-button menu-button" aria-label="Open menu"
              aria-controls="drawer" aria-expanded="false">…</button>
      …
    </header>
  </main>
  <dialog id="drawer" class="drawer" aria-label="Navigation">
    <nav class="sidebar">…</nav>
  </dialog>
</div>
```

- The drawer holds a second copy of the navigation, never collapsed. The inline one is
  `display: none` on a phone, so it leaves the Tab order and the accessibility
  tree. In a component framework this is the same component rendered in both
  places; give each copy its own ids, since `aria-controls` and folding
  sections point at ids.
- Keep the `<dialog>` inside `.app-shell`. It is drawn in the top layer, but it
  still inherits the tokens from its parent; moved to `<body>` (a portal), it
  needs the token block on itself.
- The drawer's header has a close button where the collapse button sits, on
  the right column. The collapse button has no job in a drawer: leave it out
  of the copy, or hide it with `.drawer .collapse-button { display: none; }`.
  The copy never takes the desktop's collapsed or closed state either; in a
  component framework, pass it a prop that forces it open (frameworks.md).

A `<dialog>` opened with `showModal()` does the hard parts natively: it makes
the rest of the page inert, keeps Tab inside, closes on Esc, and gives focus
back to the menu button when it closes. A `<div>` needs all of that by hand.

## CSS

```css
.menu-button { display: none; }

@media (width < 48rem) {
  .app-shell > :is(.sidebar, .rail, .panel) { display: none; }
  .app-shell > :not(.sidebar, .rail, .panel, .drawer) { grid-column: 1 / -1; }
  .menu-button { display: grid; }
  .main-topbar { padding-inline-start: var(--sb-pad); }
}

.drawer {
  position: fixed;
  inset-block: 0;
  inset-inline: 0 auto;
  width: min(20rem, 100% - 3.5rem);
  max-width: none;
  height: 100dvh;
  max-height: none;
  margin: 0;
  padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom);
  border: 0;
  background: var(--color-sidebar-bg);
  transition:
    translate 300ms cubic-bezier(0.32, 0.72, 0, 1),
    display 300ms allow-discrete,
    overlay 300ms allow-discrete;
}
.drawer:not([open]) { translate: calc(-100% * var(--sb-dir)) 0; transition-duration: 200ms; }
@starting-style {
  .drawer[open] { translate: calc(-100% * var(--sb-dir)) 0; }
}
.drawer::backdrop {
  background: rgb(0 0 0 / 0.45);
  transition: opacity 300ms, display 300ms allow-discrete, overlay 300ms allow-discrete;
}
.drawer:not([open])::backdrop { opacity: 0; transition-duration: 200ms; }
@starting-style {
  .drawer[open]::backdrop { opacity: 0; }
}
.drawer > .sidebar { width: 100%; height: 100%; box-shadow: none; }
.drawer .nav-scroll { overscroll-behavior: contain; }
html:has(.drawer[open]) { overflow: hidden; }

@media (prefers-reduced-motion: reduce) {
  .drawer,
  .drawer::backdrop { transition: none !important; }
}
```

- The main view spans every track of the shell's grid, so it takes the whole
  width whatever the grid says: open, closed, or a state remembered from the
  desktop. A flex shell ignores `grid-column` and gives it the room anyway.
- The menu button is the first thing in the top bar, an icon button whose
  center sits `spine` from the screen's start edge: the same place as the
  icons in the drawer, so the eye finds the drawer's first row right above
  where it tapped.
- `width: min(20rem, 100% - 3.5rem)` leaves a strip of the page visible. It
  shows the drawer is on top of the page, and it is what people tap to close.
- The drawer slides in from the start edge with the same strong ease-out as
  iOS sheets, and leaves faster (`200ms`) than it arrives, with its backdrop
  matching both durations.
- `@starting-style` and `allow-discrete` animate the opening and the closing
  of a dialog. Where a browser lacks them the drawer simply appears and
  disappears, which is fine.
- `::backdrop` is a pseudo-element, so the shell's reduced-motion rule
  (`.app-shell *`) does not reach it: it has its own line.
- `overscroll-behavior: contain` stops a long list from scrolling the page
  under the drawer when it reaches its end; the `:has` rule stops the page
  from scrolling under the backdrop.
- `env(safe-area-inset-*)` keeps the first and last rows clear of the notch
  and the home indicator. It needs `viewport-fit=cover` in the viewport meta
  tag.

## Opening and closing

```js
const drawer = document.querySelector('#drawer')
const menu = document.querySelector('.menu-button')
if (!(drawer instanceof HTMLDialogElement) || !(menu instanceof HTMLButtonElement)) {
  throw new Error('Missing drawer or menu button')
}

// The history entry says whether the drawer is open, so Back closes it instead of leaving the page.
const phone = matchMedia('(width < 48rem)')
const hasEntry = () => history.state?.overlay === 'menu'
const sync = () => {
  const isOpen = hasEntry() && phone.matches
  if (isOpen && !drawer.open) drawer.showModal()
  if (!isOpen && drawer.open) drawer.close()
  menu.setAttribute('aria-expanded', String(isOpen))
}

menu.addEventListener('click', () => {
  history.pushState({ ...history.state, overlay: 'menu' }, '')
  sync()
})
drawer.addEventListener('close', () => {
  menu.setAttribute('aria-expanded', 'false')
  // Closed by Esc, the button or a tap outside: drop the entry that is left.
  if (hasEntry()) history.back()
})
drawer.addEventListener('click', (event) => {
  // A tap on the backdrop targets the dialog itself, outside its box.
  const box = drawer.getBoundingClientRect()
  const outside = event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom
  if (event.target === drawer && outside) drawer.close()

  const link = event.target instanceof Element ? event.target.closest('a[href]') : null
  const opensElsewhere = event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
  if (!(link instanceof HTMLAnchorElement) || link.target === '_blank' || opensElsewhere) return
  // The destination takes the place of the drawer's entry. Going back here would cancel the navigation.
  event.preventDefault()
  history.replaceState({ ...history.state, overlay: null }, '')
  location.replace(link.href)
  drawer.close()
})
addEventListener('popstate', sync)
// Close the drawer if the viewport widens to desktop while it is open.
phone.addEventListener('change', sync)
sync()
```

- It closes with Esc (native), a tap on the backdrop, the close button, Back, a
  resize back to desktop, and on every navigation. In a single-page app, replace
  `location.replace` by the router's own navigation with `replace: true`, and close
  the drawer from the router as well, for links that live outside it.
- Chrome on Android closes an open `<dialog>` on Back by itself. Other browsers
  leave the page, which is why the drawer has a history entry.
- `showModal()` focuses the first focusable element inside. Put `autofocus` on
  the current page's row, so a keyboard user starts from where they are.
- The `closedby="any"` attribute does the backdrop tap without script, where
  the browser supports it. Keep the script until every browser the app
  supports does.
- A swipe to close is optional. If you add one, the drawer must follow the
  finger exactly and close past a third of its width or on a quick flick;
  otherwise leave it out, the tap is enough.

## Touch sizes

```css
@media (pointer: coarse) {
  .app-shell { --sb-row: 2.75rem; }   /* 44px rows; every derived token follows */
}
```

A finger needs about `44px`. Because every value comes from `--sb-row`, this
one line makes the rows, the bands, the rail, the inset and the spacing grow
together, and every alignment rule still holds. If the `16px` icons now look
small in their rows, raise `--sb-icon` to `1.25rem` in the same rule.

`pointer: coarse` follows the main pointer, so it covers phones and tablets
(the inline sidebar on a tablet grows too) and leaves laptops with a touch
screen at the desktop density. Controls that only appear on hover must be
visible without it there: keep them behind `@media (hover: hover)`.

## An app rail with a panel

The drawer holds the rail and the panel side by side, and switching sections
works as on the desktop:

```css
.drawer:has(> .rail) { width: min(var(--sb-rail) + var(--panel-width), 100% - 3.5rem); }
.drawer[open]:has(> .rail) { display: grid; grid-template-columns: var(--sb-rail) minmax(0, 1fr); }
.drawer .panel-inner { width: 100%; }
```

`display: grid` goes on `.drawer[open]` only: on `.drawer` it would override
the `display: none` that keeps a closed dialog hidden. The panel's inner
wrapper takes the drawer's width here, not `--panel-width`: nothing animates
its width in a drawer, so it has nothing to keep fixed.

## Checklist

- [ ] Below the breakpoint, no column sits beside the content and the menu
      button opens the drawer.
- [ ] The drawer is a modal dialog: the page behind is inert, Tab stays
      inside, Esc and a tap on the backdrop close it, and focus returns to the
      menu button.
- [ ] Choosing a link or widening back to desktop closes the drawer.
- [ ] Inside the drawer the spine, `textX` and the right column hold, as in
      any column.
- [ ] On touch screens rows are at least `44px` tall.
- [ ] The page never scrolls sideways or under the drawer.
- [ ] With reduced motion the drawer and the backdrop appear without motion.
