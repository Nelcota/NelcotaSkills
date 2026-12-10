# Audit an action composed in React

From the repository root, run `npm ci` and `node nelcota-design-system-audit/examples/react-toolbar.mts <output.html>`. Open the generated HTML in Chromium. The [React fixture](../examples/react-toolbar.mts) pre-renders ready, disabled, and loading states so each can be inspected without setup or network requests.

For a global skill installation, run the bundled example by absolute path from a project with `react` and `react-dom` installed. To use dependencies from another directory, set `REACT_DIR` to that directory. The generated HTML can be opened on its own.

## Trace the contract

1. Compare the two `ExportAction` compositions. The shared `Button` defaults to `primary` and `regular`. The example's toolbar convention gives Apply filters the primary treatment and uses `secondary` for the auxiliary Export action.
2. Trace `padding-inline` in DevTools. Before, the screen layer wins with a literal `12px`. After, the compact button consumes `--button-compact-inset`, whose value resolves from `--space-3` on `:root`. Changing `--space-3` to `20px` on `:root` updates the shared toolbar gaps and the compact Export inset. The literal inset stays at `12px`.
3. Restore the root value and set `--space-3: 20px` on the After toolbar. The button sees the new primitive and inherits the alias value of `12px`. Declare `--button-compact-inset: var(--space-3)` on that toolbar and the button inset becomes `20px`. The toolbar gap stays at `12px` because its alias still resolves on `:root`. Remove the temporary declarations when finished. [CSS custom property resolution](https://www.w3.org/TR/css-variables-1/#cycles)

## Check token inheritance in portals

Apply the toolbar's scoped `20px` compact inset from the preceding exercise. In DevTools, duplicate the compact Export button and move the duplicate directly under `body`, as a portal mounted outside the toolbar would be. Its compact variant stays the same, while its computed inset returns to `12px`. Move it back into the toolbar and verify that the `20px` inset returns. In a real audit, open the overlay and trace its mount to the theme or density scope that should supply its tokens.

## Measure wrapped spacing

Inspect the After ready toolbar at 1024 px and narrow it until Export wraps. With the fixture's default styles, 260 px exercises wrapping. Record the viewport and toolbar widths. While the buttons share a line, measure from the right edge of Apply filters to the left edge of Export. After wrapping, measure from the bottom of Apply filters to the top of Export. Both distances are `12px` in this example. Use the actual edges when child margins or distributed alignment add space. Follow the rendered direction in RTL or vertical layouts.

## Verify states and transitions

Compare the ready, disabled, and loading snapshots at desktop and phone widths. The After buttons use the secondary variant in all three states. The disabled and loading snapshots show a disabled control, and the loading snapshot includes `aria-busy="true"` and the visible “Exporting…” label.

The generated HTML is a set of static examples. When the audit covers behavior, open the real flow. Trigger Export with test data and hold the response when needed to inspect the pending state. Check the variant and feedback before activation, while the operation is pending, and after the expected response. Record the action and what changed in the rendered control at each step.

## Report the evidence

| Location | Observation | Expected reference | Evidence |
| --- | --- | --- | --- |
| Export, all states | The screen rule hardcodes the compact inset | Use the shared compact variant and its token alias | Shared code and computed styles |
| Export, all states | The wrapper uses the primary treatment | The toolbar convention assigns secondary to Export | Documented convention for this example and the shared variant |

If an application has only comparable examples, label the convention as inferred and cite those examples. If the source leaves the intended role uncertain, record the observation and the open question.
