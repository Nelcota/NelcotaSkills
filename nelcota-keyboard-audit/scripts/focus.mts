import type { Page } from "playwright";

export type FocusEvidence = {
  tag: string;
  id: string | null;
  label: string;
  focusVisible: boolean;
  outline: string;
  boxShadow: string;
};

export function inspectFocus(page: Page, modalSelector: string, expected?: string) {
  return page.evaluate(({ modalSelector, expected }) => {
    let focused = document.activeElement;

    while (focused?.shadowRoot?.activeElement) {
      focused = focused.shadowRoot.activeElement;
    }

    const modal = document.querySelector(modalSelector);
    const targets = expected === undefined ? [] : document.querySelectorAll(expected);
    const inputLabel = focused instanceof HTMLInputElement ? focused.labels?.[0]?.textContent : undefined;
    const actual: FocusEvidence | null = focused && {
      tag: focused.localName,
      id: focused.id || null,
      label: (focused.getAttribute("aria-label") || inputLabel || focused.textContent || "")
        .trim().replace(/\s+/g, " ").slice(0, 100),
      focusVisible: focused.matches(":focus-visible"),
      outline: getComputedStyle(focused).outline,
      boxShadow: getComputedStyle(focused).boxShadow,
    };
    const documentFocused = document.hasFocus();

    return {
      actual,
      matchesExpected: documentFocused && targets.length === 1 && targets[0] === focused,
      insideModal: documentFocused && Boolean(modal?.contains(focused)),
      browserBoundary: !documentFocused && focused !== null &&
        (focused === document.body || focused === document.documentElement),
      nativeModal: modal?.matches("dialog:modal") ?? false,
    };
  }, { modalSelector, expected });
}

export async function waitForFocus(page: Page, selector: string, timeout: number): Promise<void> {
  try {
    await page.waitForFunction((selector) => {
      const targets = document.querySelectorAll(selector);
      return document.hasFocus() && targets.length === 1 && targets[0] === document.activeElement;
    }, selector, { timeout });
  } catch (error) {
    if (!(error instanceof Error) || error.name !== "TimeoutError") throw error;
  }
}

export function settleFocus(page: Page): Promise<void> {
  return page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
}
