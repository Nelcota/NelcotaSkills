---
name: nelcota-color-audit
description: Audit color contrast on a web screen in light and dark themes. Use to measure text, placeholders, field borders, icon-only buttons, and focus indicators against WCAG thresholds, including hover, focus-visible, and active states.
---

# Nelcota Color Audit

Measure the colors a person actually sees. The runner reads each computed color in Chromium, resolves any color syntax such as `oklch()`, and samples the real background from a capture with text hidden. This covers gradients, images, translucent layers, and inherited opacity, which a CSS-only reading misses.

| What | Requirement |
|---|---|
| Text, values, and placeholders | 4.5:1, or 3:1 for large text (24px, or 18.67px bold). With `"level": "AAA"`, 7:1 and 4.5:1. [WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum) |
| Text field boundary (border, ring, or fill) | 3:1 against the adjacent background. [WCAG 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast) |
| Inline `<svg>` icon in a control with no visible text | 3:1 against the background behind the icon. |
| Focus indicator | Outline or ring at 3:1 against its surroundings, or a 3:1 change from the unfocused colors. The browser's default ring passes. |

Disabled controls are exempt and reported as `exempt`. A focus indicator is exempt only when the control cannot take focus: an `aria-disabled` control that can still be focused needs a visible indicator. Logos and decorative text are exempt too: exclude them with `ignore`.

1. Pick the screen and the themes it supports. Write a plan as described in [the Chromium runner reference](references/playwright.md#plan), or pass `-` to audit `body` in the light theme and discover controls for state checks. Add each theme the product ships, such as `prefers-color-scheme: dark` or a `.dark` class.
2. Run [`scripts/audit.mts`](scripts/audit.mts) from the audited project's root by its absolute path, with the app's URL, the plan, and an output folder. The runner scrolls through up to `maxScreens` screens, then measures hover, focus-visible, and active on planned targets and on one control per distinct style.
3. Review each `failed` check with its screenshot, where the measured element is outlined and numbered with the check's `index`. `review` means the background varies under the text or an effect such as `text-shadow`, `filter`, or opacity over a faded gradient makes the measurement approximate: look at the screenshot and decide. `unmeasured` lists what the runner could not reach, and `coverage.notReached` lists text that stayed off screen or covered.
4. For each finding, give the screen, theme, state, element, measured ratio, foreground and background, and the requirement. Propose the fix at the design token or component that owns the color rather than at a single element. After the fix, run the same plan again.

Exit code `0` means no check failed, `1` means at least one failed, and `2` means an invalid plan or an execution error. With `--strict`, `review`, `unmeasured`, and text that was not reached also produce `1`.

Check separately what the runner does not cover: text inside images, canvas, and video; icons drawn with icon fonts, CSS `content`, `<img>`, or `background-image`; native checkboxes, radios, and `<select>` pickers drawn by the browser; frame documents and closed shadow roots; and content inside inner scroll containers that the window scroll does not reveal. Contrast does not show whether information is conveyed by color alone, such as an error shown only in red. Check that by reading the screen.
