# Audit an action composed in React

From the repository root, run `npm ci` and `node nelcota-design-system-audit/examples/react-toolbar.mts <output.html>`. Open the generated HTML in Chromium. The [React fixture](../examples/react-toolbar.mts) pre-renders ready, disabled, and loading states so each can be inspected without setup or network requests.

For a global skill installation, run the bundled example by absolute path from a project with `react` and `react-dom` installed. To use dependencies from another directory, set `REACT_DIR` to that directory. The generated HTML can be opened on its own.

## Trace the contract

1. Compare the two `ExportAction` compositions. The shared `Button` defaults to `primary` and `regular`. The example's toolbar convention gives Apply filters the primary treatment and uses `secondary` for the auxiliary Export action.
2. Trace `padding-inline` in DevTools. Before, the screen layer wins with a literal `12px`. After, the shared compact variant uses `--button-compact-inset`, which resolves to `--space-3`. Temporarily change `--space-3` to `20px` to verify which control follows the token. Both toolbars should follow the shared gap token. Restore the value afterward.
3. Compare the three states at desktop and phone widths. Verify the secondary intent in every state. Disabled and loading buttons remain disabled. Loading adds `aria-busy` and a visible status label. Capture evidence for states that differ.

## Report the evidence

| Location | Observation | Expected reference | Evidence |
| --- | --- | --- | --- |
| Export, all states | The screen rule hardcodes the compact inset | Use the shared compact variant and its token alias | Shared code and computed styles |
| Export, all states | The wrapper uses the primary treatment | The toolbar convention assigns secondary to Export | Documented convention for this example and the shared variant |

If an application has only comparable examples, label the convention as inferred and cite those examples. If the source leaves the intended role uncertain, record the observation and the open question.
