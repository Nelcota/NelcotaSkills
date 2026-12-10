# Worked example for a filter panel

Open [the example screen](../examples/filter-panel.html) in Chromium. In this example, the shared panel owns its padding and the toolbar owns its gap. The primary button applies filters. Export is an auxiliary action and uses the shared `secondary` variant.

Inspect the **Before** and **After** sections at 1024 px and 390 px, then compare 639 px and 640 px on either side of the panel rule change. In DevTools **Styles**, expand shorthands and identify the winning declaration for each relevant longhand. In **Computed**, confirm the resulting values. The `screen` layer has higher precedence than the `components` layer when both supply a normal declaration.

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

## Resolve the actual token branch

Inspect the **Token resolution** examples. Record the winning declaration, where each alias is computed, the source of the resolved value, and the affected longhand.

| Sample | Computed padding | Resolution |
| --- | --- | --- |
| Missing token | 14 px | The missing `--audit-inset` activates the literal fallback. |
| Invalid spacing value | 0 px | The custom property supplies `red`. Substitution makes the winning padding declaration invalid at computed-value time, so padding takes its initial value. |
| Non-inherited registered token | 8 px | The child uses the property registration's initial value. The parent has a 20 px value and the registration disables inheritance. |

Temporarily set `--audit-inset: 6px` directly on the first two samples and set `--registered-inset: 6px` on the third. Each should now compute to 6 px. Record the initial and fallback branches separately from the declared token references. [Invalid custom property substitutions](https://www.w3.org/TR/css-variables-1/#invalid-variables) · [Registered properties](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@property)

## Classify overrides by effect

Inspect **Competing important rules**. Both layers declare `padding-inline` with `!important`. The `components` layer wins at 12 px even though the screen rule uses an ID selector and declares 24 px. Disable the winning declaration in DevTools to see the screen rule take effect, and restore it after the check. Record the 24 px rule as inactive in the original condition. For a winning override, check the component contract before classifying it as a deviation. A documented customization point, such as the compact inset in the [React exercise](react-composition.md#trace-the-contract), has a different owner from a screen rule that directly sets the final padding. [CSS cascade](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Cascade/Introduction)

## Live overlay mounts

Click **Open scoped overlay**, inspect the open popover, and identify its ancestor `.overlay-scope`. Its 20 px padding comes from that scope's `--overlay-inset`. The popover is in the browser's top layer and inherits through the DOM tree.

Dismiss it, then click **Open body-mounted overlay**. The click moves the overlay under `body` before opening it. Inspect the live open element under its new parent. The scoped alias is absent there, so padding resolves to the 12 px document default. Record the trigger scope, the live mount, and the active fallback. For a real app, compare the mount with the intended provider and check whether the project supports a themed portal target.
