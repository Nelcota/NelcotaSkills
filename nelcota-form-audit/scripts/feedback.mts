import { setTimeout as delay } from "node:timers/promises";
import type { CDPSession, ElementHandle, Page, Locator } from "playwright";
import type { Field, Message } from "./plan.mts";

const sessions = new WeakMap<Page, Promise<CDPSession>>();
let axToken = 0;

// Assistive technologies read the invalid state from the accessibility tree. Chromium exposes
// aria-invalid="true" and some native constraint failures there, but not an empty required field,
// and aria-invalid="false" hides a native failure. Null means that the state could not be read.
async function accessibleInvalid(page: Page, control: ElementHandle): Promise<boolean | null> {
  let session = sessions.get(page);
  if (!session) {
    session = page.context().newCDPSession(page);
    sessions.set(page, session);
  }
  const key = `nelcota-form-audit-ax-${++axToken}`;
  try {
    const cdp = await session;
    await control.evaluate((element, key) => {
      Reflect.set(globalThis, Symbol.for(key), element);
    }, key);
    const { result } = await cdp.send("Runtime.evaluate", {
      expression: `globalThis[Symbol.for(${JSON.stringify(key)})]`,
    });
    const { objectId } = result;
    if (!objectId) return null;
    try {
      const { nodes } = await cdp.send("Accessibility.getPartialAXTree", {
        objectId,
        fetchRelatives: false,
      });
      const value: unknown = nodes[0]?.properties?.find(({ name }) => name === "invalid")?.value
        .value;
      return value !== undefined && value !== "false";
    } finally {
      await cdp.send("Runtime.releaseObject", { objectId }).catch(() => {});
    }
  } catch {
    return null;
  } finally {
    await control
      .evaluate((_, key) => Reflect.deleteProperty(globalThis, Symbol.for(key)), key)
      .catch(() => {});
  }
}

async function measureMessage(page: Page, message: Message, control?: Locator) {
  const controls = control ? await control.elementHandles() : [];
  try {
    const [measured, invalid] = await Promise.all([
      measureDom(page, message, controls),
      controls.length === 1 && controls[0] ? accessibleInvalid(page, controls[0]) : false,
    ]);
    return { ...measured, invalid };
  } finally {
    await Promise.all(controls.map((element) => element.dispose()));
  }
}

function measureDom(page: Page, message: Message, controls: ElementHandle[]) {
  return page.locator(message.selector).evaluateAll((elements, controls) => {
    const [element] = elements;
    const field = controls.length === 1 && controls[0] instanceof Element ? controls[0] : undefined;
    // aria-errormessage is exposed only while aria-invalid="true".
    const ariaInvalid = field?.getAttribute("aria-invalid") === "true";
    const associated = Boolean(
      element &&
      field &&
      (field.ariaDescribedByElements?.includes(element) ||
        (ariaInvalid && field.ariaErrorMessageElements?.includes(element))),
    );
    const state = { associated, controlMatches: controls.length, messageMatches: elements.length };
    const hidden = { ...state, visibility: "hidden", text: "", sourceText: "" } as const;
    if (elements.length !== 1 || !element) return hidden;

    const bounds = element.getBoundingClientRect();
    if (
      !bounds.width ||
      !bounds.height ||
      !element.checkVisibility({
        opacityProperty: true,
        visibilityProperty: true,
      })
    )
      return hidden;

    let { left, right, top, bottom } = bounds;
    let clippingApplied = false;
    let clippingNeedsReview = false;
    // Overflow clips only the boxes whose containing block chain passes through the clipping box.
    // A fixed or absolute box skips the ancestors that do not contain it.
    let escaping: "absolute" | "fixed" | null = null;
    // Content before the start of a scroll container, as in the off-screen pattern for screen-reader-only text,
    // cannot be scrolled into view. Other content of a scroll container can: the measured box moves by the scroll
    // that brings it into the container's view, so outer clipping, such as an app shell with a page that cannot
    // scroll, sees it where the user can scroll it. The offset applies to the text boxes as well.
    let offsetX = 0;
    let offsetY = 0;
    const rootOverflow = getComputedStyle(document.documentElement).overflowX;
    for (let ancestor: Element | null = element; ancestor;) {
      const styles = getComputedStyle(ancestor);
      const containsFixed =
        styles.transform !== "none" ||
        styles.perspective !== "none" ||
        styles.filter !== "none" ||
        styles.backdropFilter !== "none" ||
        styles.containerType !== "normal" ||
        /paint|layout|strict|content/.test(styles.contain) ||
        /transform|perspective|filter/.test(styles.willChange);
      const contains =
        ancestor === element ||
        escaping === null ||
        containsFixed ||
        (escaping === "absolute" && styles.position !== "static");
      // The root element, or the body when the root is not clipped, scrolls the page instead of its own box.
      const scrollsPage =
        ancestor === document.documentElement ||
        (ancestor === document.body && rootOverflow === "visible");
      const scrollsX = ["auto", "scroll"].includes(styles.overflowX);
      const scrollsY = ["auto", "scroll"].includes(styles.overflowY);
      if (
        ancestor !== element &&
        contains &&
        !scrollsPage &&
        (scrollsX || scrollsY) &&
        !["inline", "contents"].includes(styles.display)
      ) {
        const box = ancestor.getBoundingClientRect();
        const viewX = box.left + ancestor.clientLeft;
        const viewY = box.top + ancestor.clientTop;
        const rtl = styles.direction === "rtl";
        // The scroll range runs from 0 to its size, or from minus its size to 0 when the scroll origin is at the end
        // of the axis: horizontally in RTL, and in a flex container that reverses that axis, as a chat or log panel
        // with column-reverse does. A reversed axis cannot reach content past its end instead of before its start.
        const flex = styles.display.includes("flex");
        const column = styles.flexDirection.startsWith("column");
        const wrapReverse = flex && styles.flexWrap === "wrap-reverse";
        const reverseX =
          rtl !== (flex && (styles.flexDirection === "row-reverse" || (column && wrapReverse)));
        const reverseY =
          flex && (styles.flexDirection === "column-reverse" || (!column && wrapReverse));
        const rangeX = ancestor.scrollWidth - ancestor.clientWidth;
        const rangeY = ancestor.scrollHeight - ancestor.clientHeight;
        const [minX, maxX] = reverseX ? [-rangeX, 0] : [0, rangeX];
        const [minY, maxY] = reverseY ? [-rangeY, 0] : [0, rangeY];
        // The start and end edges of the content that scrolling can bring into view.
        const startX = viewX - (ancestor.scrollLeft - minX);
        const startY = viewY - (ancestor.scrollTop - minY);
        const endX = viewX + ancestor.clientWidth + (maxX - ancestor.scrollLeft);
        const endY = viewY + ancestor.clientHeight + (maxY - ancestor.scrollTop);
        if (
          (reverseY ? top >= endY : bottom <= startY) ||
          (reverseX ? left >= endX : right <= startX)
        )
          return hidden;
        // The scroll that brings the box into view, preferring its start edge, within the scroll range.
        const reveal = (
          start: number,
          end: number,
          viewStart: number,
          viewSize: number,
          startsAtEnd: boolean,
        ) => {
          const viewEnd = viewStart + viewSize;
          if (start >= viewStart && end <= viewEnd) return 0;
          if (end - start > viewSize) return startsAtEnd ? viewEnd - end : viewStart - start;
          return start < viewStart ? viewStart - start : viewEnd - end;
        };
        const clamp = (value: number, min: number, max: number) =>
          Math.min(Math.max(value, min), max);
        // Moving the content by d needs a scroll position of scrollLeft - d, inside the scroll range.
        const dx = scrollsX
          ? clamp(
              reveal(left, right, viewX, ancestor.clientWidth, rtl),
              ancestor.scrollLeft - maxX,
              ancestor.scrollLeft - minX,
            )
          : 0;
        const dy = scrollsY
          ? clamp(
              reveal(top, bottom, viewY, ancestor.clientHeight, false),
              ancestor.scrollTop - maxY,
              ancestor.scrollTop - minY,
            )
          : 0;
        left += dx;
        right += dx;
        top += dy;
        bottom += dy;
        offsetX += dx;
        offsetY += dy;
      }
      const clipsX = ["hidden", "clip"].includes(styles.overflowX);
      const clipsY = ["hidden", "clip"].includes(styles.overflowY);
      // An inline box or a display: contents box does not clip its content.
      if ((clipsX || clipsY) && contains && !["inline", "contents"].includes(styles.display)) {
        if (styles.transform !== "none" || styles.overflowClipMargin !== "0px") {
          clippingNeedsReview = true;
        } else {
          clippingApplied = true;
          const box = ancestor.getBoundingClientRect();
          const x = box.left + ancestor.clientLeft;
          const y = box.top + ancestor.clientTop;
          if (clipsX) {
            left = Math.max(left, x);
            right = Math.min(right, x + ancestor.clientWidth);
          }
          if (clipsY) {
            top = Math.max(top, y);
            bottom = Math.min(bottom, y + ancestor.clientHeight);
          }
        }
      }
      if (styles.clip !== "auto") clippingNeedsReview = true;
      const inset = /^inset\(([^()]*)\)$/.exec(styles.clipPath)?.[1];
      if (styles.clipPath !== "none") {
        const offsets =
          inset
            ?.split(/\s+round\s+/)[0]
            ?.trim()
            .split(/\s+/) ?? [];
        if (
          !offsets.length ||
          offsets.length > 4 ||
          styles.transform !== "none" ||
          offsets.some((offset) => !/^-?(?:\d+(?:\.\d+)?|\.\d+)(?:px|%)$/.test(offset))
        ) {
          clippingNeedsReview = true;
        } else {
          clippingApplied = true;
          const [
            blockStart = "0px",
            inlineEnd = blockStart,
            blockEnd = blockStart,
            inlineStart = inlineEnd,
          ] = offsets;
          const box = ancestor.getBoundingClientRect();
          const pixels = (offset: string, size: number) =>
            Number.parseFloat(offset) * (offset.endsWith("%") ? size / 100 : 1);
          top = Math.max(top, box.top + pixels(blockStart, box.height));
          right = Math.min(right, box.right - pixels(inlineEnd, box.width));
          bottom = Math.min(bottom, box.bottom - pixels(blockEnd, box.height));
          left = Math.max(left, box.left + pixels(inlineStart, box.width));
          // A bounding rectangle cannot confirm that rounded corners expose the text.
          if (inset?.includes(" round ")) clippingNeedsReview = true;
        }
      }
      if (right <= left || bottom <= top) return hidden;
      if (contains)
        escaping =
          styles.position === "fixed"
            ? "fixed"
            : styles.position === "absolute"
              ? "absolute"
              : null;
      // A modal dialog, an open popover, or a fullscreen element renders in the top layer, above its ancestors.
      if (ancestor.matches(":modal, :popover-open, :fullscreen")) break;
      const root = ancestor.getRootNode();
      ancestor =
        ancestor.assignedSlot ??
        ancestor.parentElement ??
        (root instanceof ShadowRoot ? root.host : null);
    }

    // Page scrolling reaches content before the viewport, but not a box fixed to the viewport, which moves with it.
    const page = document.scrollingElement ?? document.documentElement;
    const [pageX, pageY] = escaping === "fixed" ? [0, 0] : [scrollX, scrollY];
    if (
      bottom + pageY <= 0 ||
      (getComputedStyle(page).direction === "rtl"
        ? left + pageX >= page.clientWidth
        : right + pageX <= 0)
    )
      return hidden;

    if (clippingApplied) {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let exposesText = false;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent?.trim()) continue;
        range.selectNodeContents(node);
        for (const { x, y, width, height } of range.getClientRects()) {
          const rect = {
            left: x + offsetX,
            right: x + width + offsetX,
            top: y + offsetY,
            bottom: y + height + offsetY,
          };
          if (rect.right <= left || rect.left >= right || rect.bottom <= top || rect.top >= bottom)
            continue;
          exposesText = true;
          if (rect.left < left || rect.right > right || rect.top < top || rect.bottom > bottom) {
            clippingNeedsReview = true;
          }
        }
      }
      if (!exposesText) return hidden;
    }

    // The rendered text follows text-transform. The source text keeps the case the author wrote, and takes only
    // the text of rendered elements, so text that the user cannot see does not match.
    const normalize = (value: string | null | undefined) =>
      value?.replace(/\s+/g, " ").trim() ?? "";
    const rendered = (node: Node) =>
      node.parentElement !== null &&
      !node.parentElement.closest("script, style, template") &&
      node.parentElement.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const sourceWalker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let source = "";
    for (let node = sourceWalker.nextNode(); node; node = sourceWalker.nextNode()) {
      if (rendered(node)) source += node.textContent;
    }
    return {
      ...state,
      visibility: clippingNeedsReview ? ("manual-review" as const) : ("visible" as const),
      text: normalize(element instanceof HTMLElement ? element.innerText : element.textContent),
      sourceText: normalize(source),
    };
  }, controls);
}

export function readMessage(page: Page, message: Message) {
  return measureMessage(page, message);
}

// The plan text matches the rendered text or the source text, with whitespace runs collapsed in both.
export function matchesText(
  { text, sourceText }: { text: string; sourceText: string },
  expected?: string,
): boolean {
  if (expected === undefined) return text.length > 0;
  const wanted = expected.replace(/\s+/g, " ").trim();
  return text.includes(wanted) || sourceText.includes(wanted);
}

// Page reads have no Playwright timeout, so bound them around a held or released response.
export async function withinTimeout<T>(operation: Promise<T>, timeout: number): Promise<T> {
  operation.catch(() => {});
  const expired = Promise.withResolvers<never>();
  const timer = setTimeout(() => {
    const error = new Error(`Page operation exceeded ${timeout} ms`);
    error.name = "TimeoutError";
    expired.reject(error);
  }, timeout);
  try {
    return await Promise.race([operation, expired.promise]);
  } finally {
    clearTimeout(timer);
  }
}

export async function waitForFeedback<T>(
  read: () => Promise<T>,
  ready: (sample: T) => boolean,
  timeout: number,
): Promise<T> {
  const deadline = performance.now() + timeout;
  for (;;) {
    const sample = await read();
    const remaining = deadline - performance.now();
    if (ready(sample) || remaining <= 0) return sample;
    await delay(Math.min(20, remaining));
  }
}

export async function inspectFieldError(page: Page, form: Locator, field: Field) {
  const message = await measureMessage(page, field.error, form.locator(field.selector));
  const visible = message.visibility === "visible";
  const textMatches = matchesText(message, field.error.text);
  return {
    field: field.selector,
    message: field.error.selector,
    visible,
    ...(message.visibility === "manual-review" && { visibility: message.visibility }),
    ...(message.controlMatches !== 1 && { controlMatches: message.controlMatches }),
    ...(message.messageMatches > 1 && { messageMatches: message.messageMatches }),
    textMatches,
    invalid: message.invalid === true,
    ...(message.invalid === null && { invalidStateUnavailable: true }),
    associated: message.associated,
    passed: visible && textMatches && message.associated && message.invalid === true,
  };
}
