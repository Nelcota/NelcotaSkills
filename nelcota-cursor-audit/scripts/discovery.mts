import type { Page } from "playwright";
import type { Check, DiscoveryOptions, MenuPlan } from "./plan.mts";

export async function discoverChecks(
  page: Page,
  options: DiscoveryOptions,
  menu?: Pick<MenuPlan, "selector" | "itemSelector" | "ready">,
) {
  const optionsWithMenu = { ...options, menu };
  function sample({ maxControls, expect, menu }: typeof optionsWithMenu) {
    function oneVisible(selector: string): Element | undefined {
      const matches = document.querySelectorAll(selector);
      const element = matches.length === 1 ? matches[0] : undefined;
      if (!element) return;
      const { width, height } = element.getBoundingClientRect();
      if (width && height && getComputedStyle(element).visibility === "visible") return element;
    }

    const root = menu ? oneVisible(menu.selector) : document;
    if (!root) return null;
    if (root instanceof Element && root.getAttribute("aria-busy") === "true") return null;
    if (menu?.ready !== undefined && !oneVisible(menu.ready)) return null;
    const interactive = [
      "a[href]", "button", "summary", "input:not([type=hidden])", "textarea", "select",
      "[contenteditable=true]", "[draggable=true]", '[role="button"]', '[role="link"]',
      '[role="slider"]', '[role="switch"]', '[role="checkbox"]', '[role="tab"]',
      '[role="menuitem"]', '[role="menuitemcheckbox"]', '[role="menuitemradio"]',
      '[role="combobox"]', '[role="option"]', '[aria-haspopup]:not([aria-haspopup="false"])',
    ].join(", ");
    const checks: Check[] = [];
    let controls = 0;
    let truncated = false;

    function selectorFor(element: Element): string {
      if (element.id) {
        const id = `#${CSS.escape(element.id)}`;
        if (document.querySelectorAll(id).length === 1) return id;
      }

      const parent = element.parentElement;
      if (!parent) return ":root";

      const position = [...parent.children].indexOf(element) + 1;
      return `${selectorFor(parent)} > :nth-child(${position})`;
    }

    function checkAt(
      element: Element,
      box: DOMRect,
      x: number,
      y: number,
      label: string,
      expected?: string,
    ): Check | undefined {
      if (!menu && (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight)) return;

      const at: [number, number] = [(x - box.left) / box.width, (y - box.top) / box.height];
      if (at.some((offset) => offset < 0 || offset >= 1)) return;

      return { selector: selectorFor(element), label, at, ...(expected && { expect: expected }) };
    }

    function kindFor(control: Element): keyof DiscoveryOptions["expect"] {
      if (control.closest(':disabled, [aria-disabled="true"]')) return "disabled";
      if (control.matches("[draggable=true]")) return "drag";
      if (control.matches('a[href], [role="link"]')) return "link";
      if (control.matches('button, [role="button"], input:is([type=button], [type=submit], [type=reset])')) {
        return "button";
      }
      if (control.matches('textarea, [contenteditable=true], input:is(:not([type]), [type=text], [type=search], [type=email], [type=number], [type=tel], [type=url], [type=password])')) {
        return "text";
      }
      return "other";
    }

    const sampledCards = new Set<Element>();

    function sampleCard(control: Element, name: string) {
      const card = control.parentElement?.closest('article, li, [role=listitem], [data-slot=card]');
      if (!card || card.matches(interactive) || sampledCards.has(card)) return;

      const box = card.getBoundingClientRect();
      for (const [dx, dy] of [[0.5, 0.5], [0.15, 0.5], [0.85, 0.5], [0.5, 0.85]] as const) {
        const x = box.left + box.width * dx;
        const y = box.top + box.height * dy;
        const hit = document.elementFromPoint(x, y);
        if (!hit || !card.contains(hit) || hit.closest(interactive)) continue;

        const check = checkAt(card, box, x, y, `${name} · surrounding card`, expect.surface);
        if (!check) continue;

        checks.push(check);
        sampledCards.add(card);
        return;
      }
    }

    const candidates = menu?.itemSelector ? `${interactive}, ${menu.itemSelector}` : interactive;
    for (const control of root.querySelectorAll(candidates)) {
      const box = control.getBoundingClientRect();
      if (!box.width || !box.height || getComputedStyle(control).visibility !== "visible") continue;

      const positions: [string, number, number][] = [
        ["center", box.left + box.width / 2, box.top + box.height / 2],
        ["leading edge", box.left + Math.min(3, box.width / 4), box.top + box.height / 2],
        ["trailing edge", box.right - Math.min(3, box.width / 4), box.top + box.height / 2],
      ];
      const icon = control.querySelector("svg, [data-icon]")?.getBoundingClientRect();
      if (icon?.width && icon.height) {
        positions.push(["icon", icon.left + icon.width / 2, icon.top + icon.height / 2]);
      }

      if (!menu && !positions.some(([, x, y]) => {
        const hit = document.elementFromPoint(x, y);
        return hit && control.contains(hit);
      })) continue;

      if (controls >= maxControls) {
        truncated = true;
        break;
      }

      controls++;
      const kind = kindFor(control);
      const name = control.getAttribute("aria-label")?.trim() ||
        control.textContent?.trim().replace(/\s+/g, " ").slice(0, 60) ||
        control.getAttribute("name") || `${kind} ${controls}`;

      for (const [position, x, y] of positions) {
        const check = checkAt(control, box, x, y, `${name} · ${position}`, expect[kind]);
        if (check) checks.push(check);
      }

      if (!menu) sampleCard(control, name);
    }

    return { checks, controls, truncated };
  }

  if (!menu) {
    const result = await page.evaluate(sample, optionsWithMenu);
    if (!result) throw new Error("The page was unavailable during discovery");
    return result;
  }

  // Wait for readiness and collect the candidates in the same browser evaluation.
  const result = await page.waitForFunction(sample, optionsWithMenu);
  try {
    const sampled = await result.jsonValue();
    if (!sampled) throw new Error(`Menu was unavailable during discovery: ${menu.selector}`);
    return sampled;
  } finally {
    await result.dispose();
  }
}
