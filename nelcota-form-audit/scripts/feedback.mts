import { setTimeout as delay } from "node:timers/promises";
import type { Locator, Page } from "playwright";
import type { Field, Message } from "./plan.mts";

function readVisibleMessage(locator: Locator): Promise<{ id: string; text: string } | null> {
  return locator.evaluateAll((elements) => {
    const [element] = elements;
    if (elements.length !== 1 || !element) return null;

    const { width, height } = element.getBoundingClientRect();
    if (!width || !height || !element.checkVisibility({
      opacityProperty: true,
      visibilityProperty: true,
    })) return null;

    const text = element instanceof HTMLElement ? element.innerText : element.textContent;
    return { id: element.id, text: text?.trim() ?? "" };
  });
}

function matchesText(text: string, expected?: string): boolean {
  return expected === undefined ? text.length > 0 : text.includes(expected);
}

export async function visibleMessage(page: Page, message: Message, timeout: number): Promise<boolean> {
  const locator = page.locator(message.selector);
  const deadline = performance.now() + timeout;

  for (;;) {
    const visible = await readVisibleMessage(locator);
    if (visible && matchesText(visible.text, message.text)) return true;

    const remaining = deadline - performance.now();
    if (remaining <= 0) return false;

    await delay(Math.min(50, remaining));
  }
}

export async function inspectFieldError(page: Page, form: Locator, field: Field) {
  const control = form.locator(field.selector);
  const message = await readVisibleMessage(page.locator(field.error.selector));
  const visible = message !== null;
  const textMatches = message !== null && matchesText(message.text, field.error.text);

  const state = await control.evaluate((element, errorId) => {
    const ariaInvalid = element.getAttribute("aria-invalid") === "true";
    const describedBy = element.getAttribute("aria-describedby")?.split(/\s+/) ?? [];
    const errorMessage = element.getAttribute("aria-errormessage")?.split(/\s+/) ?? [];

    return {
      invalid: ariaInvalid || element.matches(":invalid"),
      associated: errorId !== null &&
        (describedBy.includes(errorId) || (ariaInvalid && errorMessage.includes(errorId))),
    };
  }, message?.id || null);

  return {
    field: field.selector,
    message: field.error.selector,
    visible,
    textMatches,
    ...state,
    passed: visible && textMatches && state.associated && state.invalid,
  };
}
