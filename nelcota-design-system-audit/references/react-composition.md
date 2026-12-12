# Audit an action composed in React

Run both commands from the installed skill folder with Node 26. If React and React DOM are installed elsewhere, set `REACT_DIR` to the project directory containing their `node_modules`.

```sh
node examples/react-toolbar.mts toolbar.html
node examples/react-toolbar.mts --reference reference.html
```

Open both files in Chromium at the same viewport width. The [React fixture](../examples/react-toolbar.mts) renders the screen in `toolbar.html`. The independent `reference.html` loads only the shared theme and component styles. Both pages are static snapshots.

## Trace the contract

1. Compare the two `ExportAction` compositions. The shared `Button` defaults to `primary` and `regular`. The example's toolbar convention gives Apply filters the primary treatment and uses `secondary` for the auxiliary Export action.
2. In DevTools, expand the `padding` shorthand and trace the block and inline longhands independently. The block inset for both buttons follows `--button-block-inset` to `--space-2`. Before, the screen layer sets the inline inset with a literal `12px`. After, the compact button consumes `--button-compact-inset`, which resolves to `--space-3` on `:root`. Change `--space-2` to `10px` and `--space-3` to `20px` on `:root`. Both block insets become `10px`, only the After inline inset becomes `20px`, and the toolbar gap becomes `20px` through its own alias.
3. Restore the root values and set `--space-3: 20px` on the **After · ready** toolbar. The button sees the new primitive and inherits the alias value of `12px`. Redeclare `--button-compact-inset: var(--space-3)` on the toolbar and the inline inset becomes `20px`. The toolbar gap stays at `12px` because its alias still resolves on `:root`. For this exercise, the compact inset is the supported density customization point. A screen rule that assigns `padding-inline` bypasses that contract. Remove the temporary declarations when finished. [var() substitution](https://www.w3.org/TR/css-variables-1/#substitute-a-var)

## Compare the rendered variant

At a `640px` viewport, inspect the dark, narrow, loading case on both pages. Confirm that the query container measures `320px` and the buttons expose `secondary`, `compact`, and `aria-busy="true"`. The shared `Button` in `reference.html` computes to a `12px` inline inset and `rgb(44, 69, 104)` background. The wrapper in `toolbar.html` computes to `24px` and `rgb(33, 71, 132)` because the screen rule wins under the combined media, container, theme, and loading conditions.

Trace the requested props through the wrapper to the DOM node that owns the styles. Match the reference's state, theme, and container before comparing computed properties. Temporarily disable the winning screen rule in DevTools and confirm that both values return to the shared reference. Compare the wrapper again just below and above the viewport range, at a wider container, and with the light and ready controls. [CSS container queries](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Containment/Container_queries)

To see how a same-page comparison can miss a deviation, restore the rule, set both viewports to `700px` and add the following rule only to `toolbar.html`.

```css
@layer screen {
  [data-audit-theme="dark"] .button[aria-busy="true"] { padding-inline: 24px; }
}
```

Both buttons on the screen now measure `24px` in the dark loading case. The independent page still measures `12px`. Remove the temporary rule and confirm that both pages return to `12px`.

For live overlays and inheritance, use the [filter-panel audit](worked-example.md#live-overlay-mounts).

## Measure wrapped spacing

Inspect the After ready toolbar at 1024 px and narrow it until Export wraps. With the fixture's default styles, 260 px exercises wrapping. Record the viewport and toolbar widths. While the buttons share a line, measure from the right edge of Apply filters to the left edge of Export. After wrapping, measure from the bottom of Apply filters to the top of Export. Both distances are `12px` in this example. Use the actual edges when child margins or distributed alignment add space. Follow the rendered direction in RTL or vertical layouts.

## Verify states and transitions

Compare the ready, disabled, and loading snapshots in the Before and After rows at desktop and phone widths. The After Export button uses the secondary variant in all three states, while Apply filters keeps the primary variant. The disabled and loading snapshots show a disabled control, and the loading snapshot includes `aria-busy="true"` and the visible “Exporting…” label.

The generated HTML is a set of static examples. When the audit covers behavior, open the real flow. Trigger Export with test data and hold the response when needed to inspect the pending state. Check the variant and feedback before activation, while the operation is pending, and after the expected response. Record the action and what changed in the rendered control at each step.

## Record coverage

Derive the planned rows from the route, component contract, and conditional rules. Record the actual viewport and query-container width, plus the state, theme or density, mount, and inspected properties. Include both sides of relevant boundaries and the combinations that can change the winner. Combine properties in one row only when the same evidence verifies each of them. In this example, the reference and wrapper share the same inline toolbar mount in each row.

| Component and properties | State and theme | Viewport and container | Evidence | Result |
| --- | --- | --- | --- | --- |
| Export wrapper, inline padding and background | Loading, dark | 639 px / 320 px | Browser verified, snapshot | Matches shared reference |
| Export wrapper, inline padding and background | Loading, dark | 640 px / 320 px | Browser verified, snapshot | Screen layer overrides both values |
| Export wrapper, inline padding and background | Loading, dark | 699 px / 320 px | Browser verified, snapshot | Screen layer overrides both values |
| Export wrapper, inline padding and background | Loading, dark | 700 px / 320 px | Browser verified, snapshot | Matches shared reference |
| Export wrapper, inline padding and background | Loading, dark | 640 px / 400 px | Browser verified, snapshot | Matches shared reference |
| Export wrapper, inline padding and background | Loading, light | 640 px / 320 px | Browser verified, snapshot | Matches shared reference |
| Export wrapper, inline padding and background | Ready, dark | 640 px / 320 px | Browser verified, snapshot | Matches shared reference |
| Export wrapper, loading feedback contract | Loading, dark, keyboard activation | 640 px / 320 px | Code only | The shared code sets busy, label, and disabled state. Keyboard activation is unverified. |
| Export wrapper, success feedback | Loading to success, dark | 640 px / 320 px | Blocked | The static fixture has no network transition |

This matrix has seven browser-verified rows out of nine applicable planned rows. A browser-verified deviation counts as covered. A snapshot records a rendered state. Mark a transition browser verified after exercising it. Use **code only** for source evidence, **blocked** with the reason a check could not run, and **unverified** for a planned check that was not attempted. Exclude **not applicable** rows from the denominator only with a stated reason. If the scope is still unknown, describe what remains undiscovered before claiming coverage for the screen.

## Report the evidence

Use the report columns from the skill. Paths are relative to the skill folder.

| Location | Current | Source | Reference | Evidence | Proposed fix |
| --- | --- | --- | --- | --- | --- |
| Export, Before snapshots | Literal `padding-inline: 12px` | `examples/react-toolbar.mts:173` | Compact size through `--button-compact-inset`, `examples/react-toolbar.mts:118` and `:144` | Shared code, computed styles | Use `size: "compact"` and remove `screen-export` |
| Export, Before snapshots | Primary treatment | `examples/react-toolbar.mts:69` | Toolbar convention in step 1 above and `secondary` variant at `examples/react-toolbar.mts:145` | Documented guidance | Use `intent: "secondary"` |
| Export comparison, dark loading at 640–699 px in a container up to 320 px | `24px` inline inset and `rgb(33, 71, 132)` fill | `examples/react-toolbar.mts:176-181` | Independent reference in the same condition, `12px` and `rgb(44, 69, 104)`, `examples/react-toolbar.mts:144-153` | Shared code, matching DOM attributes, computed styles | Remove the screen rule so the shared variant applies |

If an application has only comparable examples, label the convention as inferred and cite those examples. If the source leaves the intended role uncertain, record the observation and the open question.
