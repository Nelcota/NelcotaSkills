# Browser Verification

Run these probes in the browser console or the agent's browser JavaScript tool. The final probe injects a temporary style to check a CSS change.

## Contents
1. Prepare the environment
2. Audit text contrast
3. Check contrast between two colors
4. Inspect computed styles for a state
5. Check alignment
6. Check focus under a fixed header
7. Simulate gesture events
8. Test CSS without restarting the app

---

## 1. Prepare the environment

- **Themes.** Use the app's theme control or set `document.documentElement.style.colorScheme = "dark"` when the CSS uses `light-dark()`.
- **Mobile.** Check a 375 × 812 viewport and a width of 320 px. Reload when the app detects input or viewport capabilities on startup.
- **Forced colors.** In Chrome DevTools, open Rendering and emulate `forced-colors: active`.
- **Reduced motion.** In Rendering, emulate `prefers-reduced-motion: reduce`.
- **Keyboard.** Go through the screen using only Tab, Shift+Tab, Enter, Space, Esc, and the arrow keys.

## 2. Audit text contrast

This probe inspects visible text, composites translucent background layers, and reports text below 4.5:1 or 3:1 for large text. It skips text over background images.

```js
(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    // The canvas resolves any CSS color (oklch, color-mix, light-dark already computed) to sRGB.
    const toRgba = (color) => {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = "#000";
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
        return [r, g, b, a / 255];
    };
    const blend = (top, bottom) =>
        [0, 1, 2].map((i) => top[i] * top[3] + bottom[i] * (1 - top[3])).concat(1);
    const luminance = ([r, g, b]) => {
        const channel = (value) => {
            const v = value / 255;
            return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };
    const ratio = (a, b) => {
        const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
        return (high + 0.05) / (low + 0.05);
    };
    const backgroundOf = (element) => {
        const layers = [];
        for (let current = element; current !== null; current = current.parentElement) {
            const style = getComputedStyle(current);
            if (style.backgroundImage.includes("url")) {
                return null;
            }
            const color = toRgba(style.backgroundColor);
            if (color[3] > 0) {
                layers.push(color);
            }
            if (color[3] === 1) {
                break;
            }
        }
        let result = toRgba(getComputedStyle(document.documentElement).backgroundColor);
        if (result[3] === 0) {
            result = [255, 255, 255, 1];
        }
        for (const layer of layers.reverse()) {
            result = blend(layer, result);
        }
        return result;
    };
    const failures = {};
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        const element = node.parentElement;
        const text = node.textContent.trim();
        if (text.length === 0 || element.closest("[hidden], .visually-hidden, .sr-only") !== null) {
            continue;
        }
        if (element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) === false) {
            continue;
        }
        const style = getComputedStyle(element);
        const background = backgroundOf(element);
        if (background === null) {
            continue;
        }
        const foreground = blend(toRgba(style.color), background);
        const value = ratio(foreground, background);
        const size = parseFloat(style.fontSize);
        const isLarge = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
        if (value < (isLarge ? 3 : 4.5)) {
            const key = `${element.tagName.toLowerCase()}.${String(element.className).split(" ")[0]}`;
            failures[key] = [Math.round(value * 100) / 100, text.slice(0, 24), style.color];
        }
    }
    return [getComputedStyle(document.documentElement).colorScheme, failures];
})();
```

Force hover or focus in DevTools when checking those states. This probe skips gradients, images, and non-text elements. Use the next probe for borders, icons, and focus rings.

## 3. Check contrast between two colors

For field borders, icons, focus rings, and state indicators, use a 3:1 target where applicable. First paste `canvas`, `context`, `toRgba`, `blend`, `luminance`, and `ratio` from the previous probe into the console outside the function.

```js
const field = document.querySelector("input");
const border = toRgba(getComputedStyle(field).borderTopColor);
const page = toRgba(getComputedStyle(field.parentElement).backgroundColor);
ratio(blend(border, page), page);
```

## 4. Inspect computed styles for a state

Read the styles the browser actually applied.

```js
const props = ["cursor", "outline", "outlineOffset", "boxShadow", "opacity", "borderColor", "backgroundColor"];
const pick = (element) => Object.fromEntries(props.map((p) => [p, getComputedStyle(element)[p]]));
[...document.querySelectorAll('button[aria-disabled="true"], button:disabled, [aria-busy="true"]')]
    .map((element) => [element.textContent.trim().slice(0, 20), pick(element)]);
```

For hover, focus, and press, use **Force element state** in DevTools and run the probe again. To find selectors matching unintended elements, such as `select:read-only`, inspect their matches directly.

```js
document.querySelectorAll("select:read-only").length; // > 0 means every select matches
```

## 5. Check alignment

Compare the left edges of elements that should align.

```js
["h1", ".toolbar", "table th:first-child", ".canvas-controls"]
    .map((selector) => [selector, document.querySelector(selector)?.getBoundingClientRect().left]);
```

Measure the actual size of icon buttons. Targets should be at least 24 × 24 px where applicable.

```js
[...document.querySelectorAll("button")]
    .map((button) => [button.getAttribute("aria-label") ?? button.textContent.trim(), button.getBoundingClientRect()])
    .filter(([, rect]) => rect.width < 24 || rect.height < 24);
```

## 6. Check focus under a fixed header

Identify the actual scrolling element before editing `scroll-padding`.

```js
[...document.querySelectorAll("*")].filter((element) => {
    const style = getComputedStyle(element);
    return /(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight;
});
```

Focus an item near the end of the list and compare its position with the header.

```js
const item = document.querySelectorAll("a, button")[40];
item.focus();
[item.getBoundingClientRect().top, document.querySelector("header").getBoundingClientRect().bottom];
```

## 7. Simulate gesture events

A synthetic wheel event with `ctrlKey: true` can exercise the canvas pinch path without a trackpad.

```js
const canvas = document.querySelector(".canvas");
const rect = canvas.getBoundingClientRect();
const at = { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2, bubbles: true, cancelable: true };
canvas.dispatchEvent(new WheelEvent("wheel", { ...at, deltaX: 0, deltaY: 40 }));               // two-finger scroll: pan
canvas.dispatchEvent(new WheelEvent("wheel", { ...at, deltaY: -10, ctrlKey: true }));          // pinch out: zoom in
canvas.dispatchEvent(new WheelEvent("wheel", { ...at, deltaY: 50, shiftKey: true }));          // shift + wheel: horizontal pan
```

Read the canvas layer's `transform` before and after. For drag cursors, inspect `getComputedStyle(canvas).cursor` and the computed cursor on a child during `pointerdown` and `pointermove`.

Synthetic events leave hardware behavior unverified. Safari pinch uses `gesturechange`, and synthetic events do not reproduce trackpad inertia. Report the hardware scenarios you did not test.

## 8. Test CSS without restarting the app

When file synchronization overwrites local experiments, inject a temporary rule into the page to verify it before editing the source file.

```js
const style = document.createElement("style");
style.textContent = `:root { --line: light-dark(#8d8b85, #6b6a65); }`;
document.head.append(style);
```

Measure and adjust the value before applying it in the project CSS. Remove the temporary `<style>` or reload before verifying the final change.
