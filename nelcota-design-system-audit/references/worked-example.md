# Worked example for a filter panel

Open [the example screen](../examples/filter-panel.html) in Chromium. In this example, the shared panel owns its padding and the toolbar owns its gap. The primary button applies filters. Export is an auxiliary action and uses the shared `secondary` variant.

Inspect the **Before** and **After** sections at 1024 px and 390 px. In DevTools **Styles**, identify the winning rule and follow each custom property to its definition. In **Computed**, confirm the resulting value. The `screen` layer has higher precedence than the `components` layer when both supply a normal declaration.

## Panel padding

The `screen` layer applies `padding-inline: 14px` at 640 px and above. The shared `.panel` uses `padding: var(--panel-inset)`. That alias resolves to `--space-4` on desktop and `--space-3` on mobile.

| Viewport | Before | After |
| --- | --- | --- |
| 1024 px | 14 px inline | 16 px inline |
| 390 px | 12 px inline | 12 px inline |

Remove the screen-level override so the shared component controls both breakpoints.

## Toolbar gap

The `screen` layer applies a literal `gap: 8px`. The shared `.toolbar` uses `var(--toolbar-gap)`, which resolves to `--space-2` (8 px). Both versions compute to 8 px at each viewport.

Remove the literal override so changes to `--toolbar-gap` reach the toolbar. To confirm the token dependency, temporarily change `--toolbar-gap` to `12px` in DevTools. The **After** toolbar follows the token. The **Before** toolbar retains the literal `8px`. Restore the value when finished.

## Export button

The shared `.button` uses the primary background by default. Export computes to `rgb(20, 63, 133)` before the fix. The shared `secondary` variant computes to `rgb(237, 242, 249)` at both widths.

Apply `data-variant="secondary"` to Export and keep the primary variant for Apply filters.
