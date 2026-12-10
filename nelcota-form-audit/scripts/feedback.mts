import { setTimeout as delay } from "node:timers/promises";
import type { Page, Locator } from "playwright";
import type { Field, Message } from "./plan.mts";

export function readMessage(page: Page, message: Message) {
  return page.locator(message.selector).evaluateAll((elements) => {
    const [element] = elements;
    const hidden = { visibility: "hidden", id: "", text: "" } as const;
    if (elements.length !== 1 || !element) return hidden;

    const bounds = element.getBoundingClientRect();
    if (!bounds.width || !bounds.height || !element.checkVisibility({
      opacityProperty: true,
      visibilityProperty: true,
    })) return hidden;

    let { left, right, top, bottom } = bounds;
    let insetApplied = false;
    let clippingNeedsReview = false;
    for (let ancestor: Element | null = element; ancestor;) {
      const styles = getComputedStyle(ancestor);
      if (styles.clip !== "auto") clippingNeedsReview = true;
      const inset = /^inset\(([^()]*)\)$/.exec(styles.clipPath)?.[1];
      if (styles.clipPath !== "none") {
        const offsets = inset?.split(/\s+round\s+/)[0]?.trim().split(/\s+/) ?? [];
        if (!offsets.length || offsets.length > 4 || styles.transform !== "none" ||
            offsets.some((offset) => !/^-?(?:\d+(?:\.\d+)?|\.\d+)(?:px|%)$/.test(offset))) {
          clippingNeedsReview = true;
        } else {
          insetApplied = true;
          const [blockStart = "0px", inlineEnd = blockStart, blockEnd = blockStart, inlineStart = inlineEnd] = offsets;
          const box = ancestor.getBoundingClientRect();
          const pixels = (offset: string, size: number) =>
            Number.parseFloat(offset) * (offset.endsWith("%") ? size / 100 : 1);
          top = Math.max(top, box.top + pixels(blockStart, box.height));
          right = Math.min(right, box.right - pixels(inlineEnd, box.width));
          bottom = Math.min(bottom, box.bottom - pixels(blockEnd, box.height));
          left = Math.max(left, box.left + pixels(inlineStart, box.width));
          if (right <= left || bottom <= top) return hidden;
          // A bounding rectangle cannot confirm that rounded corners expose the text.
          if (inset?.includes(" round ")) clippingNeedsReview = true;
        }
      }
      const root = ancestor.getRootNode();
      ancestor = ancestor.assignedSlot ?? ancestor.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
    }

    if (insetApplied) {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let exposesText = false;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent?.trim()) continue;
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) {
          if (rect.right <= left || rect.left >= right || rect.bottom <= top || rect.top >= bottom) continue;
          exposesText = true;
          if (rect.left < left || rect.right > right || rect.top < top || rect.bottom > bottom) {
            clippingNeedsReview = true;
          }
        }
      }
      if (!exposesText) return hidden;
    }

    const text = element instanceof HTMLElement ? element.innerText : element.textContent;
    return {
      visibility: clippingNeedsReview ? "manual-review" as const : "visible" as const,
      id: element.id,
      text: text?.trim() ?? "",
    };
  });
}

export function matchesText(text: string, expected?: string): boolean {
  return expected === undefined ? text.length > 0 : text.includes(expected);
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
    await delay(Math.min(50, remaining));
  }
}

export async function inspectFieldError(page: Page, form: Locator, field: Field) {
  const control = form.locator(field.selector);
  const message = await readMessage(page, field.error);
  const visible = message.visibility === "visible";
  const textMatches = matchesText(message.text, field.error.text);
  const state = await control.evaluate((element, errorId) => {
    const ariaInvalid = element.getAttribute("aria-invalid") === "true";
    const describedBy = element.getAttribute("aria-describedby")?.split(/\s+/) ?? [];
    const errorMessage = element.getAttribute("aria-errormessage")?.split(/\s+/) ?? [];

    return {
      invalid: ariaInvalid || element.matches(":invalid"),
      associated: errorId !== null &&
        (describedBy.includes(errorId) || (ariaInvalid && errorMessage.includes(errorId))),
    };
  }, message.id || null);

  return {
    field: field.selector,
    message: field.error.selector,
    visible,
    ...(message.visibility === "manual-review" && { visibility: message.visibility }),
    textMatches,
    ...state,
    passed: visible && textMatches && state.associated && state.invalid,
  };
}
