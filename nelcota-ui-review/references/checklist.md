# Review Checklist by Dimension

Read the section for the current round. Each section covers checks and pitfalls encountered in reviews.

## Contents
1. Browser defaults
2. Hover, focus, and press
3. Disabled, busy, and read-only
4. Placeholders, loading, and empty states
5. Errors and alerts
6. Tooltips and dialogs
7. Menus and popovers
8. Tables and lists
9. Forms and field boundaries
10. Buttons and links
11. Icons and images
12. Typography
13. Color and contrast
14. Shadows and elevation
15. Spacing and alignment
16. Animation and transitions
17. Cursors and scrolling
18. Canvas gestures

---

## 1. Browser defaults

Check both themes for the following details.

- Check the arrow, background, and list for `<select>`. Use `appearance: base-select` with styled `::picker(select)` where supported, or `appearance: none` with a custom arrow. Align select text with neighboring inputs.
- Use palette colors for `scrollbar-color` and use `scrollbar-width: thin` where appropriate. Check the result in dark mode.
- Style `::selection` with palette colors and sufficient contrast.
- When `:autofill` or `:-webkit-autofill` sets an incompatible background, use an inset `box-shadow` in the field color and `-webkit-text-fill-color`.
- Check the search clear button (`::-webkit-search-cancel-button`) and decoration on `input[type="search"]`.
- Check number input spinners (`::-webkit-inner-spin-button` and `appearance: textfield`). Use text inputs for identifiers such as postal codes, tax IDs, and card numbers.
- Use `accent-color` for checkboxes, radios, range inputs, and progress indicators where appropriate.
- Set `color-scheme: light dark` on `:root` so native controls and scrollbars respect the theme.
- Give placeholder text sufficient contrast and distinguish it from an entered value.

## 2. Hover, focus, and press

- Use one focus ring across the app, such as `:focus-visible { outline: 2px solid <color>; outline-offset: 2px }`.
- Use a focus outline that remains visible in `forced-colors`, where box shadows may disappear.
- Use a negative `outline-offset` in dense lists and menus when a ring would overlap neighboring items.
- Containers with `overflow: hidden` can clip descendant rings. Use padding or an inset ring.
- Keep the focus ring visible when an item is also selected.
- Scope hover styles to `@media (hover: hover)` to avoid persistent hover after touch.
- Give controls `:active` feedback, such as a slight color change or displacement. Follow the project's motion rules.
- Highlight clickable rows and cards on keyboard focus with `:focus-within` or `:has(:focus-visible)` as well as on hover.
- Navigate the whole screen with Tab and Shift+Tab. Every destination should show visible focus in logical order.

## 3. Disabled, busy, and read-only

- Make unavailable controls visually clear and prevent activation. `aria-busy` signals an update. Block the action only when the flow requires it.
- Use `aria-disabled` when a disabled button needs to stay focusable, such as a submit button during saving or a control with a tooltip explaining a limit.
- Follow the project's disabled cursor convention. Reserve `wait` for a page-wide blocking operation.
- `select:read-only` matches selects because they have no native `readonly` state. Use `[aria-readonly="true"]` or `:disabled` for the intended state.
- Style read-only information such as an account email as non-editable, without active-field borders or hover feedback.

## 4. Placeholders, loading, and empty states

- Show a Suspense fallback that follows the screen layout, with decorative skeletons hidden from screen readers, or a named indicator such as "Loading".
- Set `aria-busy="true"` on the loading region. Keep announcements outside a busy live region when they should be read immediately.
- Put `role="status"` or `aria-live="polite"` regions in the DOM before their text changes.
- Give saving, saved, and error states distinct text and colors. Show an error treatment when saving fails.
- For an empty list, explain what belongs there and provide the main action. Give an empty canvas a starting hint.
- Distinguish unset choices such as "No connection" and "No group" from selected values through the project's typography or color.

## 5. Errors and alerts

- Distinguish error and success using text or icons as well as color.
- Show field errors with `aria-invalid` and `aria-describedby`. Put unexpected form errors in a single `role="alert"` near the submit action.
- Show action failures near the action and preserve entered values.
- Check that error text has 4.5:1 contrast against the alert background in both themes.

## 6. Tooltips and dialogs

- Name icon-only buttons with `aria-label`. For visual tips, consider `interestfor` with `popover="hint"` where supported and `title` as a fallback.
- Make essential information available outside tooltips.
- Open modal `<dialog>` elements with `showModal()`. Check Esc, the close button, and outside dismissal with `closedby="any"` when supported and appropriate. Return focus to the trigger.
- Use `max-block-size` and internal scrolling on tall dialogs. Use `overscroll-behavior: contain` to limit scroll chaining.
- Give dialogs a transparent border or outline as a fallback boundary when shadows are unavailable in `forced-colors`.

## 7. Menus and popovers

- Use consistent padding, corners, shadow, trigger distance, item height, icons, and focus rings across menus, selects, comboboxes, popovers, and date pickers.
- Keep active and highlighted items visible in `forced-colors`. Consider `Highlight` and `HighlightText`, and use `forced-color-adjust` carefully.
- Use anchor positioning or the project's UI library. Flip the overlay when it does not fit.
- Check targets of at least 24 × 24 px and aim for about 44 px for mobile menu items.

## 8. Tables and lists

- Give `<table>` an accessible name through `<caption>` or `aria-label`.
- Use `tabular-nums` and right-align numeric columns.
- Give clickable rows a real `<a>` or `<button>` that covers the intended area. Highlight the row on hover and focus.
- Make truncated text available in full through a tooltip, `title`, or expansion on focus.
- Put a button inside sortable `<th>` cells and set `aria-sort` on the sorted column.

## 9. Forms and field boundaries

- When a border or fill identifies an active field, measure 3:1 against the adjacent color. A subtle divider color may fall below the minimum.
- Give fields stronger border feedback on hover and the common ring on focus.
- Share the field rule across search, filters, panels, and canvas node forms.
- Show labels above inputs, mark optional fields, and set appropriate `autocomplete` and `inputmode` values.
- Validate with `:user-invalid` or after the first blur, once the user has had a chance to type.

## 10. Buttons and links

- Distinguish inline links with an underline or another non-color cue. Check link contrast against branded backgrounds.
- Keep back links and secondary links readable and measure their text contrast.
- Use one primary button per region and distinguish secondary and tertiary actions without adding a border to every button.
- Generic button `padding` can override icon-only button sizing. Inspect the final `.btn-icon` box with `getBoundingClientRect`.
- Use `type="button"` for form buttons that do not submit.

## 11. Icons and images

- Apply `flex: none` or `flex-shrink: 0` where icons should keep their size beside long flex content.
- Size icons in `em` or `rem` to match line height. Hide decorative icons from assistive technology with `aria-hidden="true"`.
- Supply image dimensions to prevent layout shifts, use `loading="lazy"` below the fold, and use `object-fit` for variable aspect ratios. Give meaningful images descriptive `alt` and decorative images `alt=""`.
- Provide fallbacks for third-party images such as avatars and `og:image` assets.

## 12. Typography

- Use `rem` sizes that respect user text zoom and unitless `line-height`.
- Use a small project-defined scale of sizes and weights. Keep small text at least 0.75 rem with normal text contrast.
- Consider `text-wrap: balance` for headings and `text-wrap: pretty` for paragraphs.
- Safari on iOS can zoom when text fields below 16 px get focus. Keep mobile inputs at least 16 px and allow page zoom.
- Use the ellipsis character and curly quotation marks in UI copy. Use `font-variant-numeric: tabular-nums` for changing numbers.

## 13. Color and contrast

- Run [browser contrast checks](verification.md) on each screen in both themes.
- Check 4.5:1 for normal text and 3:1 for large text. Check 3:1 against adjacent colors for essential indicators of active controls, states, and graphics.
- For text muted through opacity, check the composited color against each background, including elevated surfaces and hovered rows.
- Replace standalone colors and near-duplicates with existing palette tokens where they serve the same purpose.
- Use a limited set of dark neutrals for backgrounds, surfaces, and dividers.
- Define each theme pair once with `light-dark()`.
- Communicate meaning with a cue in addition to color.

## 14. Shadows and elevation

- Use low elevation for cards and canvas nodes and high elevation for menus, popovers, dialogs, and toasts when two levels suffice.
- Layer a short, sharp shadow with a longer, softer one where useful.
- In dark mode, give overlays a 1 px boundary using a shadow such as `0 0 0 1px <border-color>` or an outline.
- Follow the project's motion and elevation rules for card hover states.

## 15. Spacing and alignment

- Use `nelcota-gridlines` for optical edges and rendered gaps when available. Use `nelcota-design-system-audit` to trace tokens and variants in the code.

- Share the page edge through `--page-inset` across headings, lists, tables, and floating controls. Use a smaller inset on mobile.
- Compare `getBoundingClientRect().left` for the heading, first column, and controls to verify they align.
- For concentric corners, calculate inner radius as outer radius minus padding.
- Document off-grid optical adjustments, such as an icon with internal padding.
- Use consistent vertical spacing between headings and content across screens.
- A `1fr` grid track has an automatic minimum. A field's intrinsic width can overflow at 320 px. Use `minmax(0, 1fr)` for tracks containing fields that need to shrink.

## 16. Animation and transitions

- If the project disallows motion, remove `transition`, `animation`, `scroll-behavior: smooth`, and library effects or configure the library to disable them.
- When motion is allowed, keep it purposeful, brief, and interruptible. Use `prefers-reduced-motion: reduce` for nonessential movement.
- Prefer animating `transform` and `opacity` over layout properties such as `width`, `height`, and `top`.

## 17. Cursors and scrolling

- For a cursor-focused review, use `nelcota-cursor-audit` to check each actionable area and each phase of a gesture.

- Match cursors to the action. Use `pointer` for links, the project's convention for buttons, `text` for text fields, `default` for disabled controls, `grab` and `grabbing` for dragging, `move` for moving objects, and `crosshair` for connecting points.
- Keep the gesture cursor consistent across the surface. Mark the container with a state such as `data-gesture="pan"` and use `[data-gesture] * { cursor: inherit }` to propagate it across descendants.
- Set `scroll-padding-top` on the scroll container, using the height of its fixed header.
- Use `scrollbar-gutter: stable` on the scrolling element to avoid layout shifts when a scrollbar appears.
- Consider `overscroll-behavior-x: contain` on horizontal scrollers such as tabs, carousels, and wide tables to prevent browser back gestures.
- Tab to the last item of a long list with a fixed header. The focused item needs to remain visible.

## 18. Canvas gestures

Check the following in editors with pan and zoom, such as workflows, diagrams, and maps.

- Use mouse wheel or two-finger trackpad scrolling for pan. Support Shift plus wheel for horizontal pan, accounting for browsers that report the delta through `deltaY`.
- A trackpad pinch can arrive as a `wheel` event with `ctrlKey: true`. Zoom around the pointer. Support Ctrl or Cmd plus wheel where appropriate.
- Clamp zoom delta per event to keep one wheel step reasonably close to a zoom button step.
- Normalize line and page `deltaMode` values to pixels.
- Use `{ passive: false }` with `preventDefault()` when overriding the browser's scroll or zoom for a canvas gesture.
- Support dragging the background to pan and offer click or keyboard alternatives such as zoom buttons and arrow keys.
- Isolate the pure event-to-view calculation. Test pan, pinch in and out, Cmd, delta clamping, Shift, `deltaMode`, and invalid input.
- Explain controls in the canvas help, for example, "Scroll or drag the background to pan. Pinch or use Ctrl and the mouse wheel to zoom."
- Report hardware gaps, including a physical trackpad and Safari pinch events (`gesturestart` and `gesturechange`), when they were not verified.
