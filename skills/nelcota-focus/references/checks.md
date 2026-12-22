# How each check is measured

Everything runs in a real Chromium, with animations and transitions frozen at
their end so a ring is drawn at once. Keys are sent as real key events over the
DevTools protocol, so the browser does what it would do for a person: move
focus, press buttons, close dialogs.

## The Tab walk

From the top of a freshly loaded page, the audit presses Tab and reads the
focused element (through open shadow roots) after each press, up to
`--max-stops` (200). It ends when focus comes back to the first stop or leaves
the page for the browser's own controls (`complete`). Focus that returns to a
later stop is a `trap`; a press that leaves focus in place is `stuck`. Inside an
iframe the page sees only the frame, so the walk keeps pressing until focus
leaves it.

### `no-ring`

The area of the stop, with 8px around it for an offset ring, is captured twice:
focused, and right after `blur()`. Identical pixels mean nothing on screen tells
the user where focus is. The text selection Tab puts in a field is collapsed
first, so it cannot pass for a ring. Any visible change counts as a ring,
including a background or border change; judging whether a ring is strong
enough (WCAG 2.4.13) is left to the person.

The `cause` is the last style rule that matches the element (with `:focus`,
`:focus-visible` and `:focus-within` taken out of its selector) and sets the
outline to `none`, `0` or `transparent`. Rules in style sheets from another
origin cannot be read, and the cause is then empty.

### `hidden-focus`

The focused element is not drawn (`checkVisibility` with opacity and
visibility, or a box of 4px² or less), sits inside a collapsed ancestor that
clips it (`overflow: hidden` or `clip` with a box of 4px² or less, as in an
accordion closed with `max-height: 0`), or lies outside the viewport even after
the browser scrolled to it. A hidden input whose label or parent shows a change
when it takes focus (a custom checkbox drawn on its label) is fine. The `cause`
is the outermost hidden ancestor and what hides it, usually the closed drawer
or panel whose content is still in the tab order.

### `obscured`

Five points of the focused element are hit tested: the center and the middle
of each edge (corners are left out, since a rounded corner shows what lies
behind it). Every point under another element is `issue` (fully obscured, WCAG
2.4.11); some of them is `warn`. The `cause` is the fixed or sticky ancestor of
the covering element and its height, which is the room to reserve. A bottom bar
covers the last elements of the page when the page cannot scroll further, which
is why it needs padding under the content as well as `scroll-padding`.

Tab only ever brings a stop in from the bottom, so after a complete walk the
audit goes back with Shift+Tab from the last stop and checks the same points
again: a sticky header taller than `scroll-padding-top` (one that wraps on a
phone) covers stops only on the way back. Those findings end in "going back
with Shift+Tab".

### `sideways`

The page is wider than the viewport and focusing the stop either scrolled it
sideways or left it past the right edge. The `cause` is the outermost ancestor
wider than the viewport: usually a grid or flex child whose min-content width
(a row of buttons, a long word) pushed it out, fixed with `min-width: 0` on it.

### `clipped-ring`

The outline plus its offset, or a centered outer box-shadow with zero blur,
reaches past a clipping ancestor. A partially visible ring is a warning.
When the pixel check finds no visible change, a clipped ring is an issue.
Offset, blurred and inset shadows are outside this geometry check.

### `order`

For each pair of consecutive stops where the second is read before the first
(on the same line and to its left, or wholly above it), the audit looks at the
two branches of their nearest common ancestor. It reports the pair only when
those branches are themselves drawn in the other order and a declaration
explains it: `order`, `flex-direction: *-reverse`, `flex-wrap: wrap-reverse`,
explicit grid placement, `grid-auto-flow: dense`, or `position: absolute/fixed`.
Moving from the bottom of a sidebar to the top of the main column is normal
reading and is not reported. Right-to-left pages are read left to right for
now.

The fix has a trade-off when the layout changes with the width: `order: -1`
that lifts a sidebar on phones moves it up for the eye only. Either keep the
wide layout and let the sidebar fall to the end on phones, or move it in the
DOM and place it with grid on wide screens; the second moves the warning to
the wide layout. Pick the order most people use and say which one you kept.

### `no-name`

The accessible name and role come from the browser's accessibility tree
(`Accessibility.getPartialAXTree`), the same computation screen readers get.
An empty name is reported, except for roles `none` and `presentation`.

## Static checks

### `unreachable`

The outermost element with a computed `cursor: pointer` that is not focusable,
not inside a link, button, label or other control, has no focusable descendant,
is not inert and is on screen. The hand cursor finds the candidates, and the
browser says who listens for a click (`DOMDebugger.getEventListeners`):

- the element or something in it: `issue`;
- only something around it, up to `window` (a framework that handles clicks on
  the root, or an analytics script): `warn`, check whether it acts;
- nobody: decoration, not reported.

### `positive-tabindex`

Every element with `tabindex` above 0.

## Hand-made controls: `no-key-action`

A ring shows where focus is; it does not say the control works. Every focusable
element that is no native control, has the role `button`, `link`, `checkbox` or
`switch`, or no role and nothing focusable in it, and is not disabled, is looked
at. Openers are left to the check below. The element gets focus on a freshly
loaded page, then Enter, then Space. Any of these is an answer: a `click`, a
`preventDefault()` on the key, a change in the document, focus moving, a
navigation. One key that works is enough.

With no answer to either key:

- it handles the click itself and listens for no key: `issue`;
- it handles the click and listens for keys, or only an ancestor handles the
  click: `warn`, since its effect may be one the audit cannot see;
- nobody handles a click: nothing, since the mouse does nothing either.

At most 12 controls are pressed per run; the report counts the rest as
`untried`. A page that changes by itself (a clock, a ticker) can pass for an
answer, and a control that only sends a request from its key handler can pass
for silent. Other roles (`tab`, `option`, `slider`) have keys of their own and
are not pressed. Controls inside shadow roots are not looked at.

## Openers

An opener is a visible, enabled element with `commandfor`, `popovertarget`,
`aria-haspopup` or `aria-expanded`, plus every match of `--opener` (at most 12
in all). Each one starts from a freshly loaded page: it gets focus, then Enter.

- If the page navigated, it was a link and nothing is checked.
- What opened is its declared target (`commandfor`, `popovertarget`,
  `aria-controls`) once shown, else the first newly shown `dialog[open]`,
  `:popover-open`, `role="dialog" | "alertdialog" | "menu" | "listbox"`,
  `aria-modal="true"`, or layer (a `position: fixed` or `absolute` element),
  so a hand-made dropdown or overlay with no role is found too.
- Nothing opened and neither `aria-expanded` nor any open container changed:
  `no-keyboard-open`.
- A plain disclosure (an accordion panel) is not a popover or overlay and has
  no focus contract: it is left alone.

What opened is a `modal` (`:modal`, `aria-modal="true"`, or a fixed layer
over 80% of the screen), a non-modal `dialog` (its role, or an opener with
`aria-haspopup="dialog"`), a `menu` (`role="menu"`/`listbox`, `menuitem`s, a
`focusgroup="menu"`, or an opener with `aria-haspopup="true"`/`"menu"`/
`"listbox"`) or a `popup`. Then:

1. `no-focus-in`: a modal or menu opened and focus is not inside it.
2. `no-arrows` (APG, menus with two items or more): ArrowDown from the first item
   leaves focus where it was.
3. `trap-leak` (modals): Tab, pressed one more time than it has items, lands on
   an element outside it. Focus on the browser's own controls is fine: that is
   where a native modal sends it between its last and first item.
4. `handmade-modal` (APG): a modal that is not a `<dialog>` opened with
   `showModal()`.
5. `no-escape` (APG): Esc leaves it open. WCAG 2.1.2 only fails when no key at all
   leaves it. Otherwise `focus-lost` when focus is not
   back on the opener.

## Removed items: `removal-lost`

Runs only with `--remove <selector>`, since it deletes for real. On a freshly
loaded page it presses each `--setup` in order, focuses the last match of the
selector on screen, then presses Enter and each `--confirm`. The item counts as
removed when there are fewer matches than before, within 3 seconds. Then, on
another fresh page, it does the same from the top of the list, up to three times,
which empties a short list.

After each removal the page has a little over a second to move focus. Focus on
any element passes: check on screen that it is a sensible one. With focus on the
page itself (`document.body`), one Tab is pressed:

- it lands earlier among the tab stops than where the item was, so the person is
  sent back, as when the whole list is drawn again: `issue`;
- it goes on from the same place: `warn`. The browser remembers the spot when only
  the item leaves, but there is no ring and a screen reader is left with nothing
  to read. That is Chromium, the only browser measured.

A short list hides the difference: near the top, going back to the first item and
going on from the same place are the same stop. Test with four items or more.

`not proven` (exit 3) means nothing on screen matched, or Enter removed nothing.
Without `--remove`, buttons inside a list item, row or article whose name says
remove or delete, in a few languages, are counted as `removers` and never pressed.

Not covered: closing a toast, a pressed button that is disabled or drawn again
without its item leaving (a quantity), and whether the removal is announced.
