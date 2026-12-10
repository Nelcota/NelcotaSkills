import type { Page } from "playwright";

export type FocusEvidence = {
  tag: string;
  id: string | null;
  label: string;
  focusVisible: boolean;
  outline: string;
  boxShadow: string;
};

type FocusQuery = { modalSelector: string; expected: string[]; waitForMatch?: boolean };

function readFocus({ modalSelector, expected, waitForMatch }: FocusQuery) {
  let focused = document.activeElement;
  while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement;

  const roots: (Document | ShadowRoot)[] = [document];
  for (const root of roots) {
    for (const element of root.querySelectorAll("*")) {
      if (element.shadowRoot) roots.push(element.shadowRoot);
    }
  }

  function uniqueMatch(selector: string) {
    const matches = roots.flatMap((root) => [...root.querySelectorAll(selector)]);
    return matches.length === 1 ? matches[0] : undefined;
  }

  const documentFocused = document.hasFocus();
  const matchedIndex = documentFocused && focused
    ? expected.findIndex((selector) => uniqueMatch(selector) === focused)
    : -1;
  if (waitForMatch && matchedIndex < 0) return null;

  const modal = uniqueMatch(modalSelector);
  let insideModal = false;
  for (let ancestor = focused; modal && ancestor;) {
    if (ancestor === modal) {
      insideModal = documentFocused;
      break;
    }
    const root = ancestor.getRootNode();
    ancestor = ancestor.assignedSlot ?? ancestor.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  }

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

  return {
    actual,
    matchesExpected: matchedIndex >= 0,
    matchedIndex,
    insideModal,
    browserBoundary: !documentFocused && focused !== null &&
      (focused === document.body || focused === document.documentElement),
    nativeModal: modal?.matches("dialog:modal") ?? false,
  };
}

export async function inspectFocus(page: Page, modalSelector: string, expected: string | string[] = []) {
  const result = await page.evaluate(readFocus, {
    modalSelector, expected: typeof expected === "string" ? [expected] : expected,
  });
  if (!result) throw new Error("Focus could not be inspected");
  return result;
}

export async function waitForFocus(page: Page, modalSelector: string, selector: string, timeout: number): Promise<void> {
  try {
    const result = await page.waitForFunction(readFocus,
      { modalSelector, expected: [selector], waitForMatch: true }, { timeout });
    await result.dispose();
  } catch (error) {
    if (!(error instanceof Error) || error.name !== "TimeoutError") throw error;
  }
}

export function settleFocus(page: Page): Promise<void> {
  return page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
}
