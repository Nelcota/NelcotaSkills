# Fixes for clicks that do nothing

## Contents

- [A row with a page and a list](#a-row-with-a-page-and-a-list)
- [A list that never folds back](#a-list-that-never-folds-back)
- [A card that looks like a button](#a-card-that-looks-like-a-button)
- [Something on top](#something-on-top)
- [A link that leads nowhere](#a-link-that-leads-nowhere)
- [One dead item among equals](#one-dead-item-among-equals)
- [A click that nobody can see](#a-click-that-nobody-can-see)

## A row with a page and a list

A menu row that leads to a page and also has a list under it. The first click opens
the page. The person is now there, the row shows an arrow, and clicking it again does
nothing: the link leads to where they already are.

Lead to the page from anywhere else, and switch the list once in it:

```html
<div class="row">
  <a href="/copy" aria-current="page">Copy</a>
  <button aria-expanded="true" aria-controls="copy-list" aria-label="Copy tools">⌄</button>
</div>
<ul id="copy-list">…</ul>
```

```js
const switchInItsPage = ({ link, button, list }) => {
  const toggle = () => {
    const isOpen = button.getAttribute('aria-expanded') === 'true'

    button.setAttribute('aria-expanded', String(!isOpen))
    list.hidden = isOpen
  }

  button.onclick = toggle
  link.onclick = (event) => {
    // With Ctrl, Cmd or Shift the person asked for another tab or window.
    if (link.pathname !== location.pathname || event.ctrlKey || event.metaKey || event.shiftKey) return

    event.preventDefault()
    toggle()
  }
}
```

In React, compare the current path with the row's `href` in its `onClick` (or in the
link's own hook, such as `onNavigate` in Next.js) and do the same. Keep the button:
it is how the list opens without leaving the page, and what a screen reader finds.

## A list that never folds back

The handler sets "open" instead of switching it, or a click inside also counts as a
click outside: one closes it, the other opens it again.

```js
// Opens, and never closes.
button.onclick = () => setOpen(true)

// Switches.
button.onclick = () => setOpen((isOpen) => !isOpen)
```

For the second cause, leave the button out of "outside":

```js
const closeOutside = ({ panel, button, close }) => {
  document.addEventListener('pointerdown', ({ target }) => {
    if (!panel.contains(target) && !button.contains(target)) close()
  })
}
```

`<details>`, `popover` with `popovertarget`, and the menus of the project's component
library already do both.

## A card that looks like a button

It has the hand cursor or changes under the mouse, and no action. Decide what it is:

- **It opens something:** make the title a link and stretch it over the card, so the
  keyboard and a new tab work too.

  ```css
  .card { position: relative; }
  .card h3 a::after { content: ''; position: absolute; inset: 0; }
  /* Other buttons of the card stay above the link. */
  .card button { position: relative; }
  ```

- **It is only to read:** take away `cursor: pointer` and the change under the mouse.

## Something on top

The line names what receives the click. The usual ones:

- **A layer that is only decoration** (a gradient, a glow): `pointer-events: none`.
- **A menu or dialog that closed with `opacity: 0`** and is still there: add
  `visibility: hidden` or `hidden` to its closed state.
- **The stretched link of a card**: `position: relative` on the button above it.
- **A header that stays on top** after a jump: `scroll-margin-top` on the target.

## A link that leads nowhere

- `href="#"` with a handler is a button: write `<button type="button">`. Without
  one, it was left for later: give it its address or take it out.
- `href="#prices"` with no such part: give the section its `id`, or fix the name.
- An address that opens an error page: look for who else uses the old address, and
  redirect it when people may have it saved.

## One dead item among equals

The others answer, so the code works. What is different in this item?

- The handler was added to the items that existed then, and this one came later (a
  new row, the next page, a search). Listen on the list instead:

  ```js
  list.addEventListener('click', (event) => {
    const order = event.target.closest('[data-order]')

    if (order === null) return

    openOrder(order.dataset.order)
  })
  ```

- Its data lacks a field the handler needs, and the handler stops without a word.
- Its type has no case in the `switch`, or no entry in the map of actions.

## A click that nobody can see

The click works and the screen does not say so: a "refresh" with the same data, a copy
to the clipboard, a filter that finds what was already there. Say it beside the button,
in the words of the action ("Updated now", "Copied"), and put `role="status"` on the
place where the words appear, so a screen reader says them too.
