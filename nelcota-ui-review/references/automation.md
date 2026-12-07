# Automate UI Checks with Playwright

Use these Playwright checks when tests are requested or when they cover a specific contrast, focus, or layout regression. Adapt the pages and scenarios to the project's suite.

## Contents
1. axe coverage and supplementary checks
2. Structure
3. Check modules
4. Test each page in each mode
5. Screenshots
6. Common pitfalls

---

## 1. axe coverage and supplementary checks

`@axe-core/playwright` with the `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, and `wcag22aa` tags checks issues such as text contrast, accessible names, roles, landmarks, and target size (2.5.8). Supplement it with these checks.

| Criterion | Supplementary check |
|---|---|
| 1.4.11 Non-text Contrast (field boundary) | `expectFieldBordersContrast` |
| 2.4.7 Focus Visible (AA) and 2.4.13 Focus Appearance (AAA) | `expectVisibleFocus` plus visual inspection |
| 2.4.11 Focus Not Obscured by a fixed header | `expectVisibleFocus` |
| 1.4.10 Reflow at 320 px | `expectNoHorizontalScroll` |
| iOS zoom on fields with text below 16 px | `expectReadableInputText` |
| Visual changes outside explicit assertions | `toHaveScreenshot` |

axe runs against the browser's current mode. Use `test.use({ colorScheme })`, `test.use({ forcedColors: "active" })`, and `test.use({ viewport })` to cover light, dark, forced colors, and 320 px.

## 2. Structure

```
e2e/
├── fixtures.ts                  # extended test with console errors and axe checks
├── ui.spec.ts                   # each page in each mode
├── ui.spec.ts-snapshots/        # Playwright-generated screenshot baselines
└── ui-checks/
    ├── contrast-ratio.ts        # WCAG ratio with translucent layers
    ├── read-edge-colors.ts      # reads the edge and background colors in the browser
    ├── find-edge.ts             # searches up to two ancestors for a visible edge
    ├── expect-field-borders-contrast.ts
    ├── expect-visible-focus.ts
    ├── expect-no-horizontal-scroll.ts
    ├── expect-readable-input-text.ts
    └── expect-ui-checks.ts      # axe, field borders, then focus
```

## 3. Check modules

### Contrast with translucent layers

```ts
export type Rgba = readonly [red: number, green: number, blue: number, alpha: number];

const OPAQUE_WHITE: Rgba = [255, 255, 255, 1];

// Layers run from the nearest background outward. A color with alpha only reads against what
// shows through it, so every layer is blended before the WCAG ratio is taken.
export function getContrastRatio(color: Rgba, layers: readonly Rgba[]): number {
    const background = layers
        .toReversed()
        .reduce((below, layer) => blend(layer, below), OPAQUE_WHITE);
    const foregroundLuminance = getRelativeLuminance(blend(color, background));
    const backgroundLuminance = getRelativeLuminance(background);
    const lighter = Math.max(foregroundLuminance, backgroundLuminance);
    const darker = Math.min(foregroundLuminance, backgroundLuminance);

    return (lighter + 0.05) / (darker + 0.05);
}

function blend(top: Rgba, bottom: Rgba): Rgba {
    const alpha = top[3];

    return [
        top[0] * alpha + bottom[0] * (1 - alpha),
        top[1] * alpha + bottom[1] * (1 - alpha),
        top[2] * alpha + bottom[2] * (1 - alpha),
        1,
    ];
}

function getRelativeLuminance(color: Rgba): number {
    return 0.2126 * toLinear(color[0]) + 0.7152 * toLinear(color[1]) + 0.0722 * toLinear(color[2]);
}

function toLinear(channel: number): number {
    const value = channel / 255;

    if (value <= 0.04045) {
        return value / 12.92;
    }

    return ((value + 0.055) / 1.055) ** 2.4;
}
```

### Read the border or ring in the browser

A canvas converts CSS colors such as `oklch`, `color-mix`, and `light-dark` to sRGB. `computedStyleMap()` provides the edge width without parsing a CSS string.

```ts
import type { Locator } from "@playwright/test";

import type { Rgba } from "./contrast-ratio";

export type Edge = "border" | "outline";

export type EdgeColors = { widthPx: number; color: Rgba; layers: Rgba[] };

const EDGE_PROPERTIES = {
    border: { color: "border-bottom-color", width: "border-bottom-width" },
    outline: { color: "outline-color", width: "outline-width" },
} as const satisfies Record<Edge, { color: string; width: string }>;

export async function readEdgeColors(element: Locator, edge: Edge): Promise<EdgeColors> {
    return await element.evaluate((target, properties) => {
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { willReadFrequently: true });
        const width = target.computedStyleMap().get(properties.width);
        const layers: [number, number, number, number][] = [];

        if (context === null) {
            throw new Error("Canvas 2D context is not available");
        }

        // An arrow, not a declaration: it must close over the context narrowed above.
        const toRgba = (cssColor: string): [number, number, number, number] => {
            context.clearRect(0, 0, 1, 1);
            context.fillStyle = "transparent";
            context.fillStyle = cssColor;
            context.fillRect(0, 0, 1, 1);

            const [red = 0, green = 0, blue = 0, alpha = 0] = context.getImageData(0, 0, 1, 1).data;

            return [red, green, blue, alpha / 255];
        };

        for (let current = target.parentElement; current !== null; current = current.parentElement) {
            const layer = toRgba(getComputedStyle(current).backgroundColor);

            layers.push(layer);

            if (layer[3] === 1) {
                break;
            }
        }

        let widthPx = 0;

        if (width instanceof CSSUnitValue) {
            widthPx = width.value;
        }

        const color = getComputedStyle(target).getPropertyValue(properties.color);

        return { widthPx, color: toRgba(color), layers };
    }, EDGE_PROPERTIES[edge]);
}
```

### Find the visible edge

```ts
import type { Locator } from "@playwright/test";

import { type Edge, type EdgeColors, readEdgeColors } from "./read-edge-colors";

// Some controls draw their border or focus ring on a wrapper (a search field with an icon, a
// combobox), so the search climbs a couple of ancestors. A transparent edge does not count: fields
// keep one for forced colors mode, where the system paints it.
const MAX_WRAPPER_DEPTH = 2;

export async function findEdge(element: Locator, edge: Edge): Promise<EdgeColors | null> {
    let box = element;

    for (let depth = 0; depth <= MAX_WRAPPER_DEPTH; depth += 1) {
        const colors = await readEdgeColors(box, edge);

        if (colors.widthPx > 0 && colors.color[3] > 0) {
            return colors;
        }

        box = box.locator("..");
    }

    return null;
}
```

### Field boundaries (1.4.11)

```ts
import { expect, type Locator, type Page } from "@playwright/test";

import { getContrastRatio } from "./contrast-ratio";
import { findEdge } from "./find-edge";

// Read-only and disabled fields are not operable, so they are left out. `select:read-only`
// matches every select, so selects are filtered by :disabled only.
const MIN_NON_TEXT_CONTRAST = 3;
const FIELD_SELECTOR = [
    "input:not([type='hidden'], [type='checkbox'], [type='radio'], [type='range'], [type='file'], [readonly], :disabled)",
    "select:not(:disabled)",
    "textarea:not([readonly], :disabled)",
].join(", ");

export async function expectFieldBordersContrast(page: Page): Promise<void> {
    const fields = await page.locator(FIELD_SELECTOR).filter({ visible: true }).all();
    const failures: string[] = [];

    for (const field of fields) {
        const failure = await checkFieldBorder(field);

        if (failure !== null) {
            failures.push(failure);
        }
    }

    expect(failures).toEqual([]);
}

async function checkFieldBorder(field: Locator): Promise<string | null> {
    const name = (await field.getAttribute("name")) ?? "unnamed field";
    const edge = await findEdge(field, "border");

    if (edge === null) {
        return `${name}: no border`;
    }

    const ratio = getContrastRatio(edge.color, edge.layers);

    if (ratio >= MIN_NON_TEXT_CONTRAST) {
        return null;
    }

    return `${name}: border ${ratio.toFixed(2)}:1`;
}
```

### Visible and unobscured focus (2.4.7, 2.4.11, 2.4.13)

Use Tab to traverse the page and mark visited elements with an attribute to detect when focus wraps. An invisible file input under a styled button, or a radio input under a card, can display its focus ring on a parent.

```ts
import { expect, type Page } from "@playwright/test";

import { getContrastRatio } from "./contrast-ratio";
import { findEdge } from "./find-edge";

const MIN_RING_WIDTH_PX = 2;
const MIN_RING_CONTRAST = 3;
const MAX_TAB_STOPS = 40;
const VISITED_ATTRIBUTE = "data-focus-checked";
const HIDDEN_SIZE_PX = 1;

type FocusTarget = { name: string; isRepeat: boolean; isObscured: boolean; isHidden: boolean };

export async function expectVisibleFocus(page: Page): Promise<void> {
    const failures: string[] = [];

    for (let stop = 0; stop < MAX_TAB_STOPS; stop += 1) {
        await page.keyboard.press("Tab");

        const target = await readFocusTarget(page);

        if (target === null || target.isRepeat === true) {
            break;
        }

        failures.push(...(await checkFocusRing(page, target)));
    }

    expect(failures).toEqual([]);
}

async function readFocusTarget(page: Page): Promise<FocusTarget | null> {
    return await page.evaluate(
        ({ visitedAttribute, hiddenSizePx }) => {
            const element = document.activeElement;

            if (element === null || element === document.body) {
                return null;
            }

            const isRepeat = element.hasAttribute(visitedAttribute);
            const rect = element.getBoundingClientRect();
            const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
            const isObscured =
                hit !== null && element.contains(hit) === false && hit.contains(element) === false;
            const isHidden =
                element.checkVisibility({ opacityProperty: true }) === false ||
                (rect.width <= hiddenSizePx && rect.height <= hiddenSizePx);
            const text = element.getAttribute("aria-label") ?? element.textContent ?? "";

            element.setAttribute(visitedAttribute, "");

            return {
                name: `${element.tagName.toLowerCase()} "${text.trim().slice(0, 40)}"`,
                isRepeat,
                isObscured,
                isHidden,
            };
        },
        { visitedAttribute: VISITED_ATTRIBUTE, hiddenSizePx: HIDDEN_SIZE_PX },
    );
}

async function checkFocusRing(page: Page, target: FocusTarget): Promise<string[]> {
    const focused = page.locator(":focus");
    const failures: string[] = [];
    let ringOwner = focused;

    if (target.isHidden === true) {
        ringOwner = focused.locator("..");
    }

    const ring = await findEdge(ringOwner, "outline");

    if (target.isObscured === true) {
        failures.push(`${target.name}: covered by other content`);
    }

    if (ring === null || ring.widthPx < MIN_RING_WIDTH_PX) {
        failures.push(`${target.name}: no focus ring`);

        return failures;
    }

    const ratio = getContrastRatio(ring.color, ring.layers);

    if (ratio < MIN_RING_CONTRAST) {
        failures.push(`${target.name}: focus ring ${ratio.toFixed(2)}:1`);
    }

    return failures;
}
```

### Reflow at 320 px (1.4.10)

Tables and carousels can scroll horizontally. Check that the page and its `<h1>` containers fit the viewport.

```ts
import { expect, type Page } from "@playwright/test";

const TOLERANCE_PX = 1;

export async function expectNoHorizontalScroll(page: Page): Promise<void> {
    const overflowing = await page.evaluate((tolerancePx) => {
        const heading: HTMLElement | null = document.querySelector("h1");
        const found: string[] = [];

        for (let current = heading; current !== null; current = current.parentElement) {
            if (current.scrollWidth > current.clientWidth + tolerancePx) {
                found.push(`${current.tagName.toLowerCase()}.${current.classList.item(0) ?? ""}`);
            }
        }

        return found;
    }, TOLERANCE_PX);

    expect(overflowing).toEqual([]);
}
```

### Field text at least 16 px

```ts
import { expect, type Page } from "@playwright/test";

// iOS Safari zooms the page into any focused field whose text is under 16px.
const MIN_INPUT_FONT_SIZE_PX = 16;
const TEXT_FIELD_SELECTOR =
    "input:not([type='hidden'], [type='checkbox'], [type='radio'], [type='range'], [type='file']), select, textarea";

export async function expectReadableInputText(page: Page): Promise<void> {
    const smallFields = await page.locator(TEXT_FIELD_SELECTOR).evaluateAll((fields, minPx) => {
        const found: string[] = [];

        for (const field of fields) {
            const fontSize = field.computedStyleMap().get("font-size");

            if (fontSize instanceof CSSUnitValue && fontSize.value < minPx && field.checkVisibility()) {
                found.push(`${field.getAttribute("name") ?? field.id}: ${fontSize.value}px`);
            }
        }

        return found;
    }, MIN_INPUT_FONT_SIZE_PX);

    expect(smallFields).toEqual([]);
}
```

### Check order

```ts
// axe first; focus last, because tabbing opens hints and scrolls the page.
export async function expectUiChecks(page: Page): Promise<void> {
    await expectNoAxeViolations(page);
    await expectFieldBordersContrast(page);
    await expectVisibleFocus(page);
}
```

## 4. Test each page in each mode

List each page with its opening steps. Include setup where needed, such as adding an item to an editor. Iterate over those pages in each test mode.

```ts
type UiPage = { name: string; isSignedIn: boolean; open: (page: Page) => Promise<void> };

const COLOR_SCHEMES = ["light", "dark"] as const;
const NARROW_VIEWPORT = { width: 320, height: 640 };

for (const colorScheme of COLOR_SCHEMES) {
    test.describe(`${colorScheme} scheme`, () => {
        test.use({ colorScheme });

        for (const uiPage of UI_PAGES) {
            test(`${uiPage.name} passes the UI checks`, async ({ page }) => {
                await visit(page, uiPage);
                await expectSameLook(page, `${uiPage.name}-${colorScheme}`);
                await expectUiChecks(page);
            });
        }
    });
}

test.describe("forced colors", () => {
    test.use({ forcedColors: "active" });
    // each page: expectSameLook + expectVisibleFocus
});

test.describe("narrow screen", () => {
    test.use({ viewport: NARROW_VIEWPORT });
    // each page: expectSameLook + expectNoHorizontalScroll + expectReadableInputText
});
```

- Create a separate user through the API for each test that needs an authenticated session.
- Take the screenshot before checks that tab through the page, because they can move focus, open tooltips, and scroll.
- Add new pages to `UI_PAGES` to run the existing suite against them.

## 5. Screenshots

```ts
async function expectSameLook(page: Page, name: string): Promise<void> {
    await expect(page).toHaveScreenshot(`${name}.png`, {
        fullPage: true,
        mask: [page.getByText(/@e2e\.example/), page.locator("input[readonly]")],
    });
}
```

- **Mask dynamic content.** Mask randomly generated names and emails, dates, and counters. Mask input elements as well, because `getByText` ignores their `value`.
- **Use a small tolerance.** Try `expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.001 } }` in `playwright.config.ts`. Antialiasing can vary slightly across runs. Check a real color, border, or position change against the chosen threshold.
- **Use platform-specific baselines.** Playwright can write `name-chromium-win32.png` and `name-chromium-linux.png`. Generate and compare screenshots in the same environment because font rendering differs by operating system.
- Run `playwright test --update-snapshots=all` after an intentional visual change and inspect the screenshot diff before committing.
- Run the suite twice without changes to confirm the baselines are stable.

## 6. Common pitfalls

- **Transparent outlines.** A field may reserve `outline: 2px solid transparent` for forced colors. Skip fully transparent edges and continue looking on the wrapper.
- **Ring on a wrapper.** `.field-box:has(:focus-visible)` can draw a ring outside the input. Check up to two ancestors.
- **Invisible input under a styled control.** Read the visible ring on the parent of a file input or a radio input in a card.
- **`select:read-only` matches selects.** Use `:disabled` for selects and `[readonly]` for inputs.
- **Automatic grid minimum.** A `1fr` track is `minmax(auto, 1fr)`. A field's intrinsic width can cause overflow at 320 px. Use `minmax(0, 1fr)` for tracks that need to shrink.
- **Combobox above a dialog.** After typing, select an option with `getByRole("option")` before moving to the next button. The options list can make the dialog `aria-hidden` while open.
- **Ambiguous `getByLabel`.** A button that shows suggestions can share the field label. Use `getByRole("combobox", { name })`.
- **Docker on Windows.** If the container started by `webServer` is still running and the next run reports "already used", stop the local service with `docker compose stop app`.
- **Production environment variables.** If the app requires email credentials or similar values to start, use test values in `webServer.env` when the tests do not call the real service.
