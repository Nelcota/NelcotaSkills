---
name: nelcota-cursor-audit
description: Audit where the mouse cursor should change in a web interface. Use for misleading clickable areas, inconsistent cursors on links, buttons and dropdown menus, or feedback during dragging, moving, and resizing.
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
| Unavailable control | Remove the indication that the action is available. Use `not-allowed` if the project uses it to communicate temporary unavailability. A control with `pointer-events: none` never shows its own cursor, so put `not-allowed` on a wrapper that receives the pointer or remove `pointer-events: none`. |
| Static content | Preserve the content's native cursor. |

For editing surfaces, check the active mode. A canvas can use `crosshair` in drawing mode and `grab` in navigation mode. [MDN cursor reference](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/cursor)

## Verify in the browser

Use [`scripts/audit.mts`](scripts/audit.mts) to repeat measurements in Chromium. Run it from the audited project's root with the script's absolute path so it uses the project's Playwright installation. Pass `--discover` with `-` as the plan argument to sample controls in the initial viewport, including open shadow roots, and nearby static card regions. Supply a JSON plan for known controls and states. On a client-rendered page, set `discovery.ready` in the plan so discovery waits for the content. An empty discovery usually means the page was not ready. Without `--allow-drag`, the probe presses a mouse button only for the `click` steps that open planned menus. Truncated discovery and unmeasured samples always fail the run. Use `--strict` to also fail when the initial viewport discovery finds no controls or a planned drag is skipped. See [how to run the audit and interpret the report](references/playwright.md).

1. Move the pointer over the control, its label, its icon, and the edges of the actionable area. Check the surrounding area where the action stops responding. Include nested actions and overlays in lists, cards, and menus.
2. For each dropdown in scope, check its trigger and open it through the normal click or hover interaction. Sample enabled and disabled items, labels, icons, item edges, and static surfaces such as headers, separators, and padding. Give each submenu its own plan entry or audit its open state directly in the browser. Configure a readiness selector for menus that load items after opening without exposing `aria-busy`. Verify native `<select>` pickers manually when the browser renders them outside the document. Report partial or unmeasured menus as coverage gaps. For virtualized menus, scroll through the full list in the browser or verify each loaded window separately.
3. Inspect the element under the point, the computed `cursor`, and the winning declaration in the Styles panel. If the cursor changes within a control, check inheritance, descendants, pseudo-elements, and overlapping layers.
4. Reproduce drag and resize gestures with the mouse. Check the cursor before, during, and after the gesture, including when crossing descendants or canceling. During native drag-and-drop, observe feedback displayed by the browser or operating system. The script reports it as unmeasured.

The probe below uses viewport coordinates. Replace them with the point being inspected.

```js
const target = document.elementFromPoint(240, 120);
if (target) console.log(target, getComputedStyle(target).cursor);
```

Visually confirm cases where the computed value is `auto` because the browser chooses the cursor for the context. Propose fixes in the component that owns the interaction and preserve feedback for keyboard and touch users.

For each finding, give the screen, exact area, state, observed cursor, expected cursor, and responsible rule. If fixes were requested, repeat the same movements after editing the code.

Summarize automatic coverage separately from planned checks, using each check's `source`. Distinguish points that matched, differed, had no expected cursor, or could not be measured. Report any control that intercepted the pointer while invisible and any sample invalidated because the control changed during measurement.
