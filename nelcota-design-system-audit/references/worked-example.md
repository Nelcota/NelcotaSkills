# Worked example for a filter panel

Open [the example screen](../examples/filter-panel.html) in Chromium. In this example, the shared panel owns its padding and the toolbar owns its gap. The primary button applies filters. Export is an auxiliary action and uses the shared `secondary` variant.

Inspect the **Before** and **After** sections at 1024 px and 390 px. In DevTools **Styles**, identify the winning rule and follow each custom property to its definition. In **Computed**, confirm the resulting value. The `screen` layer has higher precedence than the `components` layer when both supply a normal declaration.

| Location | Winning declaration before | Project reference and computed evidence | Proposed fix |
| --- | --- | --- | --- |
| Panel inline padding | The `screen` layer applies `padding-inline: 14px` at 640 px and above. | `.panel` uses `padding: var(--panel-inset)`. The alias resolves to `--space-4` (16 px) at 1024 px and `--space-3` (12 px) at 390 px. Before the fix, the browser computes 14 px horizontally at 1024 px and 12 px at 390 px. | Remove the screen-level override so the component controls both breakpoints. |
| Toolbar gap | The `screen` layer applies `gap: 8px` directly. | `.toolbar` uses `var(--toolbar-gap)`, which resolves to `--space-2` (8 px). The browser computes 8 px before and after at both widths. The override bypasses the alias even though the current pixels match. | Remove the literal override so changes to `--toolbar-gap` reach the toolbar. |
| Export results | The shared `.button` uses the primary background by default. | The export button computes `rgb(20, 63, 133)` before the fix. The shared `secondary` variant computes `rgb(237, 242, 249)` at both widths. | Apply `data-variant="secondary"` to Export. Keep the primary variant for Apply filters. |

To confirm the token dependency, temporarily change `--toolbar-gap` to `12px` in DevTools. The **After** toolbar follows it. The **Before** toolbar retains the literal `8px`. Restore the value when finished.
