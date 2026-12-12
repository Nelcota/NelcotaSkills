---
name: nelcota-cursor-audit
description: Audit mouse cursor feedback and hit areas on web controls, clickable rows, menus, draggable surfaces, and resize handles.
---

# Nelcota Cursor Audit

Identify the interaction available at the mouse position. Compare the cursor, the area that responds, and the action that takes place. Use the requested screen or flow and include states where the action changes.

## Match the cursor to the interaction

| Area or state | Expected cursor |
|---|---|
| Navigation link | Preserve the link pointer. |
| Button or actionable area | Follow the project's button convention. When only part of a card or row responds, limit the indication to that area. |
| Text field or selectable text | Preserve the text cursor where the browser shows it. |
| Draggable surface or handle | Use `grab` when the area can be grabbed and `grabbing` during the gesture. Use `move` when the cursor should communicate that an object can be moved. |
| Resize handle | Indicate the axis or direction, such as `col-resize` at a column edge or `ns-resize` on a vertically adjustable split. |
| Unavailable control | Remove the indication that the action is available. Use `not-allowed` if the project uses it to communicate temporary unavailability. A control with `pointer-events: none` never shows its own cursor, so check the wrapper that receives the pointer. Preserve the disabled behavior when adjusting styles. |
| Static content | Preserve the content's native cursor. |

For editing surfaces, check the active mode. A canvas can use `crosshair` in drawing mode and `grab` in navigation mode. [MDN cursor reference](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/cursor)

## Verify in the browser

Run [audit.mts](scripts/audit.mts) by absolute path from the app's Playwright project with Node 26 and Chromium. For initial viewport discovery, including open shadow roots and nearby static regions, run the following command.

```sh
node "/path/to/nelcota-cursor-audit/scripts/audit.mts" http://localhost:3000 - --discover --strict
```

Adapt the [example plan](examples/controls.json) for target points and menus. Set `discovery.ready` for client rendering. Planned menu clicks run even without `--allow-drag`. Enable dragging only on a test screen where the gesture is appropriate. See [plan and report](references/playwright.md) for readiness, coverage, and exit codes.

1. Move the pointer over the control, its label, its icon, and the edges of the actionable area. Check the surrounding area where the action stops responding. Include nested actions and overlays in lists, cards, and menus.
2. Open each dropdown through its trigger. Check enabled and disabled items, labels, icons, edges, headers, separators, and padding. Plan submenus separately. Use a readiness selector for delayed items. Inspect native pickers manually and scroll through virtualized lists to verify each loaded window.
3. Inspect the element under the point, the computed `cursor`, and the winning declaration in the Styles panel. If the cursor changes within a control, check inheritance, descendants, pseudo-elements, and overlapping layers.
4. Reproduce drag and resize gestures with the mouse. Check the cursor before, during, and after the gesture, including when crossing descendants or canceling. During native drag-and-drop, observe feedback displayed by the browser or operating system. The script reports it as unmeasured.

## Report findings and coverage

Read JSON from stdout. Separate planned and discovered checks by `source`. Distinguish matches, mismatches, observations without expectations, and unmeasured points. Check truncation, partial menus, invisible hit targets, and controls that changed mid-sample. With `--strict`, skipped planned drags and empty viewport discovery also fail.

Confirm `auto` visually. Report the exact area, state, actual and expected cursor, winning rule, and evidence of the available action. Recommend a change at the owning component that preserves keyboard and touch behavior. Repeat the same movements after a requested fix.
