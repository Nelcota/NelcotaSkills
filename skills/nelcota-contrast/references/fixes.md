# Fixing contrast at the cause

## Contents

- [Change the token, in every theme](#change-the-token-in-every-theme)
- [Faded text](#faded-text)
- [Text over an image](#text-over-an-image)
- [Placeholders](#placeholders)
- [Icons and field edges](#icons-and-field-edges)
- [When the brand color must stay](#when-the-brand-color-must-stay)
- [What not to do](#what-not-to-do)

## Change the token, in every theme

A failing color almost always comes from a token (`--text-muted`,
`--color-gray-400`) read by many rules. The finding names it and gives a value
that passes on every background the audit saw it on:

```
fix: --text-muted #a1a1aa → #707078 (4.58:1)
```

- Set the token where it is defined, in each theme. A dark theme usually
  redefines it under `@media (prefers-color-scheme: dark)`, `.dark`,
  `[data-theme="dark"]` or `light-dark()`: audit both schemes and fix both.
- Search its uses before moving it (`grep -rn -- '--text-muted' src`). The
  audit only saw the screens it scrolled; the token may sit on another surface
  elsewhere. Re-audit those pages too, or check the new value against their
  backgrounds.
- Tailwind v4: tokens live in `@theme` (`--color-gray-400`). Changing a palette
  step changes every `*-gray-400` class; often the right fix is to use a darker
  step in the one component (`text-gray-600`), or to add a semantic token
  (`--color-text-muted`) and point the classes at it.
- Tailwind v3: the palette is in `tailwind.config`; the same rule applies.
- The suggested value keeps the hue and chroma (OKLCH) and moves only
  lightness, the smallest change that passes, with a 0.05 margin over the line.

## Faded text

`cause: opacity: 0.5 in p.note` means the text is faded with `opacity` (or an
ancestor is). Opacity fades the text by a different amount on every background
and also fades icons and borders with it. Remove it and give the text a muted
color that passes; the `fix` value is that color.

## Text over an image

A scrim is a layer between the image and the text that darkens (or lightens)
only where the text sits:

```css
.hero {
  background:
    linear-gradient(to right, rgb(0 0 0 / 0.55), rgb(0 0 0 / 0)),
    url(hero.jpg) center / cover;
}
```

- The `fix` gives the lightest uniform veil that passes. A gradient that is
  that dark under the text and fades away from it keeps the photo brighter.
- Check every width: on a phone the crop moves and the text lands on another
  part of the image. The audit reads both widths for this reason.
- A solid or blurred panel behind the text (`background: rgb(0 0 0 / 0.6)`,
  `backdrop-filter: blur(8px)`) also works; re-audit, since blur keeps the
  image's brightness.

## Placeholders

`::placeholder` is styled on its own; the field's `color` does not reach it.
Browsers' default placeholder grey often fails on a dark surface. Give it a
color that passes, and keep a visible `<label>`: a placeholder disappears as
soon as the user types.

## Icons and field edges

- An icon-only button is read by its picture. Set the icon's color (usually
  `currentColor` from the button's `color`) at 3:1 against the surface.
- A field needs one edge at 3:1: a darker border, or a fill that differs from
  the page by 3:1. A 1px hairline at `--line` is a divider, not a field edge:
  give fields their own token (`--field-edge`).

## When the brand color must stay

If the foreground cannot change (a brand green, a logo color), change the
other side: put the text on a darker or lighter surface, use the brand color
as the background with text that passes on it, or reserve the brand color for
large text and non-text accents where 3:1 is enough.

## What not to do

- No one-off colors on the element: the next screen that reads the token keeps
  failing.
- No `text-shadow` alone to rescue text over an image: it lifts the edges, not
  the hardest tenth, and the audit keeps it in the background it measures.
- No bigger or bolder text just to cross into "large text" when the design did
  not want it.
- No `!important` over a token: change the token.
