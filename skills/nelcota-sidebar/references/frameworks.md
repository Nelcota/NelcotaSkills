# Tailwind, React and component libraries

The recipes are plain CSS so they work anywhere. This file says how to carry
them into Tailwind, React and ready-made sidebar components without losing
what makes them work: every value comes from a token, and changing
`--sb-row` moves everything together.

## Contents

- Tailwind CSS
- React
- Component libraries
- Other frameworks

## Tailwind CSS

Keep the tokens as custom properties on `.app-shell`, in the CSS file. Do not
move them into `@theme`: theme values are global constants, and these change
with density and pointer, are derived with `calc`, and can be overridden per
column. Only the curve is a true constant:

```css
@theme {
  --ease-sidebar: cubic-bezier(0.23, 1, 0.32, 1);
}
```

Point classes at the tokens with Tailwind 4's variable shorthand,
`prop-(--token)` (Tailwind 3: `prop-[var(--token)]`):

| Recipe | Classes |
| --- | --- |
| Row height, inset, gap, radius | `h-(--sb-row) px-(--sb-inset) gap-(--sb-gap) rounded-(--sb-radius)` |
| Icon box | `size-(--sb-icon) shrink-0` |
| Header, footer, top bar | `h-(--sb-band) p-(--sb-pad)` |
| Group | `flex flex-col px-(--sb-pad)` |
| Collapsed width | `w-(--sidebar-width) collapsed:w-(--sb-rail)` (variant below) |
| Width transition | `transition-[width] duration-200 ease-sidebar` |

`px-`, `ps-`, `pe-`, `start-`, `end-` and `ms-` are logical in Tailwind 4, so
they mirror in right-to-left like the recipes. Use them, not `pl-`, `left-`
or `ml-`.

Never use the spacing scale for the sidebar's geometry (`h-8`, `px-2`,
`gap-2`, `size-4`). Those are the raw numbers of SKILL.md in disguise: they
look right at one density and stay put when `--sb-row` changes. Editors and
class sorters may suggest them as "canonical" for `h-[2rem]`; the variable
classes above are what they cannot rewrite.

Rules with `calc` read badly as arbitrary values. Give them a named utility in
the CSS file and use it as a class:

```css
@utility nav-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--sb-gap);
  height: var(--sb-row);
  padding-inline: var(--sb-inset);
  border-radius: var(--sb-radius);
  white-space: nowrap;
  &:has(.count) { padding-inline-end: calc(var(--sb-row) + var(--sb-gap)); }
}
```

The collapsed state comes from two places: the sidebar's own
`data-collapsed`, and, on a static or prerendered page, the root attribute
the head script sets before the first paint (collapse.md, "Remembering the
state"). `data-[collapsed=true]:` only sees the first, so that page would
paint open and then animate shut. Define two variants that see both, and use
them instead:

```css
@custom-variant collapsed (&:is([data-collapsed="true"], :root[data-sidebar="collapsed"] .app-shell > [data-collapsed]));
@custom-variant in-collapsed (&:where([data-collapsed="true"] *, :root[data-sidebar="collapsed"] .app-shell > [data-collapsed] *));
```

`.app-shell > [data-collapsed]` is the inline sidebar only, so the drawer's
copy on a phone stays open. Keep `data-collapsed="false"` present in SSR and
static HTML when expanded (never omit it with `data-collapsed={collapsed || undefined}`),
or `:root[data-sidebar="collapsed"] .app-shell > [data-collapsed]` will not
match before hydration and the sidebar will flash open on reload.

```html
<nav class="w-(--sidebar-width) collapsed:w-(--sb-rail) …" data-collapsed="false">
  <a class="nav-row …">
    <svg class="size-(--sb-icon) shrink-0">…</svg>
    <span class="min-w-0 flex-1 truncate transition-opacity duration-150 in-collapsed:opacity-0">Inbox</span>
  </a>
</nav>
```

- Keep the reduced-motion rule
  (`.app-shell, .app-shell * { transition: none !important }`) in plain CSS
  **outside** any `@layer`. It then beats every `transition-*` class and every
  more specific transition in the recipes at once. `motion-reduce:` on each
  element would miss some.
- The variants that map to the recipes: `aria-expanded:`,
  `aria-[current=page]:`, `collapsed:` and `in-collapsed:` (above), `rtl:`, `max-md:` (under
  `48rem`, the drawer breakpoint), `pointer-coarse:` (touch sizes),
  `motion-reduce:`.
- Touch sizes stay one line of CSS on the shell
  (`@media (pointer: coarse) { .app-shell { --sb-row: 2.75rem } }`), not a
  `pointer-coarse:` class on every row.

## React

- **One toggle element.** Render one `<button>` whose attributes and icon
  change. `{collapsed ? <ExpandButton /> : <CollapseButton />}` mounts a new
  element on every click, focus falls back to the page, and the measuring
  script reports "the toggle lost focus".
- **State before the first render.** Read the saved state in the initial
  state (`useState(() => …)`) or on the server, never in `useEffect`
  (collapse.md, "Remembering the state"). One provider at the shell holds it:
  the shell's data attribute, the toggle and the top bar all read it.
- **inert.** React 19 takes `inert={closed}` as a boolean. (React 18 needed
  `inert=""` and `undefined`.)
- **Drawer.** Keep a ref to the `<dialog>`. The menu button pushes a history entry
  with the router, and an effect on that entry calls `showModal()` or `close()`, so
  Back closes it (mobile.md, "Opening and closing"). Its links navigate with
  `replace`, and take the place of that entry.
  Do not render `<dialog open={…}>`: the `open` attribute shows it as a plain,
  non-modal box, with no inert page, no Esc and no top layer.
- **Ids.** The inline sidebar and the drawer render the same component; build
  its ids with `useId()` so the two copies never share one.
- **The drawer's copy.** Give the component a `variant="drawer"` prop that
  forces it open (`data-collapsed="false"`, panel never `inert`) and leaves
  out the collapse button. Otherwise the provider's desktop state reaches the
  drawer, and a phone opens a collapsed sidebar.
- **Shortcut.** One `keydown` listener on `window`, added in an effect that
  removes it on cleanup, calling the same toggle function as the button.
- **Motion.** CSS transitions on the data attributes. No timers that flip
  classes, and no animation library for a width and an opacity.
- **Tooltips.** Render them in a portal or with the popover API, so the scroll
  area cannot clip them.

## Component libraries

Ready-made sidebars (shadcn/ui's Sidebar, MUI's Drawer, Mantine's AppShell)
bring state, accessibility and a mobile version, but hard-code their sizes.
Keep the component and point its sizes at the tokens; check the installed
version's source, since class names and variables change between releases.

- **shadcn/ui Sidebar.** The source is copied into the project
  (`components/ui/sidebar.tsx`), so editing it is expected. Its width
  variables take the tokens (`--sidebar-width-icon: var(--sb-rail)`), and its
  menu buttons' `h-8 p-2 gap-2` and `size-4` become the token classes above.
  It already remembers its state in a cookie, has `Ctrl+B` and uses a sheet on
  phones: check those against collapse.md and mobile.md rather than rebuilding
  them. Its parts carry data attributes (`data-sidebar="menu-button"` or
  `data-slot="sidebar-menu-button"`, depending on the version), which make
  good `--set` selectors for the measuring script.
- **MUI, Mantine and similar.** Pass the widths as CSS variables through the
  component's style props (`width: 'var(--sb-rail)'`) and style the list items
  with the row recipe. The library's own spacing scale has the same problem
  as Tailwind's.

## Other frameworks

Vue, Svelte, Angular and Solid follow the same rules: one toggle element that
is never re-created, the saved state in place before the first render, the
drawer opened through a reference to the `<dialog>`, and motion in CSS. The
measuring script reads the rendered page, so it checks any of them; map the
app's class names with `--set`.
