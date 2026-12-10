import type { JSHandle, Page } from "playwright";
import type { Check, DiscoveryOptions, MenuPlan } from "./plan.mts";

export type BrowserDiscovery = {
  checks: Check[];
  controls: number;
  truncated: boolean;
  declaredItems?: number;
  renderedSetItems?: number;
  unknownItemCount: boolean;
  matches(index: number, element: Element): boolean;
};

export async function discoverChecks(
  page: Page,
  options: DiscoveryOptions,
  menu?: Pick<MenuPlan, "selector" | "itemSelector" | "ready">,
  menuSelectors: string[] = [],
) {
  const optionsWithMenu = { ...options, menu, menuSelectors };
  function sample({ maxControls, expect, menu, menuSelectors }: typeof optionsWithMenu): BrowserDiscovery | null {
    function* query(root: Document | ShadowRoot | Element, selector: string): Generator<Element> {
      const matches = new Set<Element>();
      const visited = new Set<Document | ShadowRoot | Element>();
      function visit(scope: Document | ShadowRoot | Element) {
        if (visited.has(scope)) return;
        visited.add(scope);
        for (const match of scope.querySelectorAll(selector)) matches.add(match);
        const descendants = scope.querySelectorAll("*");
        const elements = scope instanceof Element ? [scope, ...descendants] : descendants;
        for (const element of elements) {
          if (element.shadowRoot) visit(element.shadowRoot);
          if (element instanceof HTMLSlotElement) {
            for (const assigned of element.assignedElements({ flatten: true })) {
              if (assigned.matches(selector)) matches.add(assigned);
              visit(assigned);
            }
          }
        }
      }
      visit(root);
      yield* matches;
    }

    function composedParent(element: Element): Element | null {
      const root = element.getRootNode();
      return element.assignedSlot ?? element.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
    }

    function contains(root: Element, item: Element): boolean {
      for (let current: Element | null = item; current; current = composedParent(current)) {
        if (current === root) return true;
      }
      return false;
    }

    function hitAt(x: number, y: number): Element | null {
      let hit = document.elementFromPoint(x, y);
      while (hit?.shadowRoot) {
        const child = hit.shadowRoot.elementFromPoint(x, y);
        if (!child || child === hit) break;
        hit = child;
      }
      return hit;
    }

    function oneVisible(selector: string): Element | undefined {
      const matches = [...query(document, selector)];
      const element = matches.length === 1 ? matches[0] : undefined;
      if (!element) return;
      const { width, height } = element.getBoundingClientRect();
      if (width && height && element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return element;
    }

    const container = menu ? oneVisible(menu.selector) : document;
    if (!container) return null;
    if (container instanceof Element && container.getAttribute("aria-busy") === "true") return null;
    if (menu?.ready !== undefined && !oneVisible(menu.ready)) return null;
    const editable = "[contenteditable]:not([contenteditable=false])";
    const interactive = [
      "a[href]", "button", "summary", "input:not([type=hidden])", "textarea", "select",
      editable, "[draggable=true]", '[role="button"]', '[role="link"]',
      '[role="slider"]', '[role="switch"]', '[role="checkbox"]', '[role="radio"]', '[role="tab"]',
      '[role="textbox"]', '[role="searchbox"]', '[role="spinbutton"]', '[role="treeitem"]', '[role="gridcell"]',
      '[role="menuitem"]', '[role="menuitemcheckbox"]', '[role="menuitemradio"]',
      '[role="combobox"]', '[role="option"]', '[aria-haspopup]:not([aria-haspopup="false"])',
    ].join(", ");
    const itemContainer = '[role="menu"], [role="listbox"]';
    const checks: Check[] = [];
    const targets: { element: Element; identity: string }[] = [];
    let controls = 0;
    let truncated = false;
    const idCounts = Map.groupBy(query(document, "[id]"), ({ id }) => id);

    function fingerprint(element: Element): string {
      return JSON.stringify([
        element.localName, element.id, element.getAttribute("role"), element.getAttribute("aria-label"),
        element.getAttribute("aria-labelledby"), element.getAttribute("href"), element.getAttribute("value"),
        element.getAttribute("aria-posinset"), element.getAttribute("data-key"),
        element.textContent?.trim().replace(/\s+/g, " "),
      ]);
    }

    function selectorFor(element: Element): string {
      if (element.id && idCounts.get(element.id)?.length === 1) return `#${CSS.escape(element.id)}`;

      const root = element.getRootNode();
      const parent = element.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
      if (!parent) return ":root";
      const siblings = element.parentElement?.children ?? (root instanceof ShadowRoot ? root.children : []);
      const position = [...siblings].indexOf(element) + 1;
      const segment = `${CSS.escape(element.localName)}:nth-child(${position})`;
      return `${selectorFor(parent)} > ${segment}`;
    }

    function checkAt(
      element: Element,
      box: DOMRect,
      x: number,
      y: number,
      label: string,
      expected?: string,
    ): boolean {
      if (!menu && (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight)) return false;

      const at: [number, number] = [(x - box.left) / box.width, (y - box.top) / box.height];
      if (at.some((offset) => offset < 0 || offset >= 1)) return false;

      const selector = selectorFor(element);
      // Playwright pierces open roots. The live target is retained separately from the reusable selector.
      const visibleSelector = element.getRootNode() instanceof ShadowRoot && selector.includes(" > ")
        ? `${selector}:visible` : selector;
      checks.push({ selector: visibleSelector, label, at, ...(expected && { expect: expected }) });
      targets.push({ element, identity: fingerprint(element) });
      return true;
    }

    function kindFor(control: Element): keyof DiscoveryOptions["expect"] {
      for (let element: Element | null = control; element; element = composedParent(element)) {
        if (element.matches(':disabled, [aria-disabled="true"]')) return "disabled";
      }
      if (control.matches("[draggable=true]")) return "drag";
      if (control.matches('a[href], [role="link"]')) return "link";
      if (control.matches('button, [role="button"], input:is([type=button], [type=submit], [type=reset])')) {
        return "button";
      }
      if (control.matches(`textarea, ${editable}, [role="textbox"], [role="searchbox"], input:is(:not([type]), [type=text], [type=search], [type=email], [type=number], [type=tel], [type=url], [type=password])`)) {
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
        const hit = hitAt(x, y);
        if (!hit || !contains(card, hit) || hit.closest(interactive)) continue;

        if (!checkAt(card, box, x, y, `${name} · surrounding card`, expect.surface)) continue;
        sampledCards.add(card);
        return;
      }
    }

    const candidates = menu?.itemSelector ? `${interactive}, ${menu.itemSelector}` : interactive;

    function owns(scope: Element, control: Element): boolean {
      for (let ancestor: Element | null = control; ancestor; ancestor = composedParent(ancestor)) {
        if (ancestor === scope) return true;
        if (ancestor.matches(itemContainer) || menuSelectors.some((selector) => ancestor?.matches(selector))) {
          return false;
        }
      }
      return false;
    }

    function candidatesIn(scope: Document | Element): Element[] {
      const found = [...query(scope, candidates)];
      return menu && scope instanceof Element ? found.filter((control) => owns(scope, control)) : found;
    }

    let root = container;
    let found = candidatesIn(root);
    // A portal wrapper can contain the menu element that owns the items.
    if (menu && root instanceof Element && !found.length && !root.matches(itemContainer)) {
      const inner = [...query(root, itemContainer)]
        .find((element) => !menuSelectors.some((selector) => element.matches(selector)));
      if (inner) {
        if (inner.getAttribute("aria-busy") === "true") return null;
        root = inner;
        found = candidatesIn(inner);
      }
    }

    const ownControls: Element[] = [];
    for (const control of found) {
      const box = control.getBoundingClientRect();
      if (!box.width || !box.height || getComputedStyle(control).visibility !== "visible") continue;
      if (menu) ownControls.push(control);

      const positions: [string, number, number][] = [
        ["center", box.left + box.width / 2, box.top + box.height / 2],
        ["leading edge", box.left + Math.min(3, box.width / 4), box.top + box.height / 2],
        ["trailing edge", box.right - Math.min(3, box.width / 4), box.top + box.height / 2],
      ];
      const icon = control.querySelector("svg, [data-icon]")?.getBoundingClientRect();
      if (icon?.width && icon.height) {
        positions.push(["icon", icon.left + icon.width / 2, icon.top + icon.height / 2]);
      }

      const kind = kindFor(control);
      // A disabled control without pointer events shows the cursor of the element behind it.
      const passesThrough = kind === "disabled" && getComputedStyle(control).pointerEvents === "none";
      if (!menu && !positions.some(([, x, y]) => {
        const hit = hitAt(x, y);
        return hit && (contains(control, hit) || (passesThrough && contains(hit, control)));
      })) continue;

      if (controls >= maxControls) {
        truncated = true;
        if (menu) continue;
        break;
      }

      controls++;
      const name = control.getAttribute("aria-label")?.trim() ||
        control.textContent?.trim().replace(/\s+/g, " ").slice(0, 60) ||
        control.getAttribute("name") || `${kind} ${controls}`;

      for (const [position, x, y] of positions) {
        checkAt(control, box, x, y, `${name} · ${position}`, expect[kind]);
      }

      if (!menu) sampleCard(control, name);
    }

    const sizes = ownControls.map((element) => Number(element.getAttribute("aria-setsize")));
    const positives = sizes.filter((size) => Number.isSafeInteger(size) && size > 0);
    const declaredItems = positives.length ? Math.max(...positives) : undefined;
    const declaredElements = ownControls.filter((_, index) => sizes[index] === declaredItems);
    const positionAttributes = declaredElements.map((element) => element.getAttribute("aria-posinset"));
    const positions = new Set(positionAttributes.map(Number)
      .filter((position) => Number.isSafeInteger(position) && position > 0 && position <= (declaredItems ?? 0)));
    return {
      checks, controls, truncated,
      ...(declaredItems !== undefined && {
        declaredItems,
        renderedSetItems: positionAttributes.some((position) => position !== null)
          ? positions.size : declaredElements.length,
      }),
      unknownItemCount: sizes.includes(-1),
      matches(index, element) {
        const target = targets[index];
        return target?.element === element && target.identity === fingerprint(element);
      },
    };
  }

  // Wait for readiness and collect the candidates in the same browser evaluation.
  const snapshot = menu
    ? await page.waitForFunction(sample, optionsWithMenu)
    : await page.evaluateHandle(sample, optionsWithMenu);
  try {
    const data = await snapshot.evaluate((sampled) => {
      if (!sampled) return null;
      const { checks, controls, truncated, declaredItems, renderedSetItems, unknownItemCount } = sampled;
      return { checks, controls, truncated, declaredItems, renderedSetItems, unknownItemCount };
    });
    if (!data) throw new Error("The page was unavailable during discovery");
    return { ...data, checks: await uniqueSelectors(page, snapshot, data.checks), snapshot };
  } catch (error) {
    await snapshot.dispose();
    throw error;
  }
}

// A DOM path can also match an element on the other side of a shadow boundary.
// Playwright resolves the selector, so its own match order selects the discovered element.
async function uniqueSelectors(
  page: Page,
  snapshot: JSHandle<BrowserDiscovery | null>,
  checks: Check[],
): Promise<Check[]> {
  const unique: Check[] = [];
  for (const [index, check] of checks.entries()) {
    const position = await page.locator(check.selector).evaluateAll(
      (elements, target) => elements.length > 1
        ? elements.findIndex((element) => target.snapshot?.matches(target.index, element)) : -1,
      { snapshot, index },
    );
    unique.push(position < 0 ? check : { ...check, selector: `${check.selector} >> nth=${position}` });
  }
  return unique;
}
