import type { JSHandle, Page } from "playwright";
import type { Check, DiscoveryOptions, MenuPlan } from "./plan.mts";

export type BrowserDiscovery = {
  checks: Check[];
  controls: number;
  truncated: boolean;
  declaredItems?: number;
  renderedSetItems?: number;
  unknownItemCount: boolean;
  issues: string[];
  // Compares the identifying content recorded at discovery. Use it before the pointer moves.
  matches(index: number, element: Element): boolean;
  // Compares element identity when the cursor is read and accepts content changed by the hover.
  confirm(index: number, element: Element): boolean;
};

type MenuScope = Pick<MenuPlan, "selector" | "itemSelector" | "ready">;
type SampleOptions = DiscoveryOptions & {
  menu?: MenuScope | undefined;
  menuSelectors: string[];
  countOnly?: boolean;
  // Identifies one discovery wait, so the time inner containers stayed hidden is not carried into the next one.
  waitId?: string;
};
export type MatchCounts = { selector: number; ready?: number };

// Playwright serializes this function and runs it in the browser, so it must not close over module values.
function sample(options: SampleOptions & { countOnly: true; menu: MenuScope }): MatchCounts;
function sample(options: SampleOptions & { countOnly?: false }): BrowserDiscovery | null;
function sample({
  maxControls,
  ready,
  expect,
  menu,
  menuSelectors,
  countOnly,
  waitId,
}: SampleOptions): BrowserDiscovery | MatchCounts | null {
  // Each selector is matched inside one document or open shadow root at a time.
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

  if (countOnly) {
    if (!menu) return { selector: 0 };
    const selector = [...query(document, menu.selector)].length;
    return menu.ready === undefined
      ? { selector }
      : { selector, ready: [...query(document, menu.ready)].length };
  }

  function composedParent(element: Element): Element | null {
    const root = element.getRootNode();
    return (
      element.assignedSlot ??
      element.parentElement ??
      (root instanceof ShadowRoot ? root.host : null)
    );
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

  function isVisible(element: Element): boolean {
    const { width, height } = element.getBoundingClientRect();
    return Boolean(
      width &&
      height &&
      element.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
    );
  }

  function oneVisible(selector: string): Element | undefined {
    const matches = [...query(document, selector)];
    const element = matches.length === 1 ? matches[0] : undefined;
    return element && isVisible(element) ? element : undefined;
  }

  const container = menu ? oneVisible(menu.selector) : document;
  if (!container) return null;
  if (container instanceof Element && container.getAttribute("aria-busy") === "true") return null;
  // A menu has its own readiness selector. The initial viewport uses discovery.ready.
  const readySelector = menu ? menu.ready : ready;
  if (readySelector !== undefined && !oneVisible(readySelector)) return null;
  const editable = "[contenteditable]:not([contenteditable=false])";
  const interactive = [
    "a[href]",
    "button",
    "summary",
    "input:not([type=hidden])",
    "textarea",
    "select",
    editable,
    "[draggable=true]",
    '[role="button"]',
    '[role="link"]',
    '[role="slider"]',
    '[role="switch"]',
    '[role="checkbox"]',
    '[role="radio"]',
    '[role="tab"]',
    '[role="textbox"]',
    '[role="searchbox"]',
    '[role="spinbutton"]',
    '[role="treeitem"]',
    '[role="gridcell"]',
    '[role="menuitem"]',
    '[role="menuitemcheckbox"]',
    '[role="menuitemradio"]',
    '[role="combobox"]',
    '[role="option"]',
    '[aria-haspopup]:not([aria-haspopup="false"])',
  ].join(", ");
  const itemContainer = '[role="menu"], [role="listbox"]';
  const declared = (element: Element) =>
    menuSelectors.some((selector) => element.matches(selector));
  const checks: Check[] = [];
  const targets: { element: Element; identity: string }[] = [];
  const issues: string[] = [];
  let controls = 0;
  let truncated = false;
  const idCounts = Map.groupBy(query(document, "[id]"), ({ id }) => id);

  // A wrapper, such as a portal, can hold the menus and listboxes that own the items.
  // Every visible inner container that the plan does not declare separately is measured with the wrapper.
  function menuScopes(container: Element, menu: MenuScope) {
    if (container.matches(itemContainer)) return [];
    const inner = [...query(container, itemContainer)].filter((element) => !declared(element));
    const visible = inner.filter(isVisible);
    if (visible.some((element) => element.getAttribute("aria-busy") === "true")) return null;
    if (inner.length && !visible.length) {
      // An inner menu can appear a frame or an animation after its wrapper. Keep waiting briefly before
      // measuring only the wrapper's own controls.
      if (waitId !== undefined) {
        const key = Symbol.for("nelcota-cursor-audit.hidden-inner");
        const store = globalThis as typeof globalThis & {
          [key: symbol]: { id: string; since: number } | undefined;
        };
        let hidden = store[key];
        if (hidden?.id !== waitId) hidden = store[key] = { id: waitId, since: performance.now() };
        if (performance.now() - hidden.since < 500) return null;
      }
      issues.push(
        `${inner.length} menu or listbox containers inside ${menu.selector} were not visible`,
      );
    }
    return visible;
  }

  function fingerprint(element: Element): string {
    return JSON.stringify([
      element.localName,
      element.id,
      element.getAttribute("role"),
      element.getAttribute("aria-label"),
      element.getAttribute("aria-labelledby"),
      element.getAttribute("href"),
      element.getAttribute("value"),
      element.getAttribute("aria-posinset"),
      element.getAttribute("data-key"),
      element.textContent?.trim().replace(/\s+/g, " "),
    ]);
  }

  function selectorFor(element: Element): string {
    if (element.id && idCounts.get(element.id)?.length === 1) return `#${CSS.escape(element.id)}`;

    const root = element.getRootNode();
    const parent = element.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
    if (!parent) return ":root";
    const siblings =
      element.parentElement?.children ?? (root instanceof ShadowRoot ? root.children : []);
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
    // A DOM path depends on the current structure, so the saved plan marks it for replacement.
    checks.push({
      selector,
      label,
      at,
      ...(expected && { expect: expected }),
      ...(selector.includes(" > ") && { unstableSelector: true }),
    });
    targets.push({ element, identity: fingerprint(element) });
    return true;
  }

  function kindFor(control: Element): keyof DiscoveryOptions["expect"] {
    // A form control inside a disabled fieldset matches :disabled itself, unless it is in the first legend.
    // Links and ARIA widgets there stay enabled, so only aria-disabled is inherited from ancestors.
    if (control.matches(":disabled")) return "disabled";
    for (let element: Element | null = control; element; element = composedParent(element)) {
      if (element.matches('[aria-disabled="true"]')) return "disabled";
    }
    if (control.matches("[draggable=true]")) return "drag";
    if (control.matches('a[href], [role="link"]')) return "link";
    if (
      control.matches(
        'button, [role="button"], input:is([type=button], [type=submit], [type=reset])',
      )
    ) {
      return "button";
    }
    if (
      control.matches(
        `textarea, ${editable}, [role="textbox"], [role="searchbox"], input:is(:not([type]), [type=text], [type=search], [type=email], [type=number], [type=tel], [type=url], [type=password])`,
      )
    ) {
      return "text";
    }
    return "other";
  }

  // The text a user sees, including text rendered in open shadow roots and the nodes assigned to their slots.
  function composedText(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
    if (!(node instanceof Element)) return "";
    if (node.localName === "template" || node.localName === "style" || node.localName === "script")
      return "";
    let children: Node[] = [...(node.shadowRoot ?? node).childNodes];
    if (node instanceof HTMLSlotElement) {
      const assigned = node.assignedNodes({ flatten: true });
      if (assigned.length) children = assigned;
    }
    return children.map(composedText).join("");
  }

  const sampledCards = new Set<Element>();

  // Unlike closest(), this also leaves an open shadow root for the control that hosts it.
  function insideControl(hit: Element): boolean {
    for (let element: Element | null = hit; element; element = composedParent(element)) {
      if (element.matches(interactive)) return true;
    }
    return false;
  }

  function sampleCard(control: Element, name: string) {
    let card: Element | null = composedParent(control);
    while (card && !card.matches("article, li, [role=listitem], [data-slot=card]"))
      card = composedParent(card);
    if (!card || card.matches(interactive) || sampledCards.has(card)) return;

    const box = card.getBoundingClientRect();
    for (const [dx, dy] of [
      [0.5, 0.5],
      [0.15, 0.5],
      [0.85, 0.5],
      [0.5, 0.85],
    ] as const) {
      const x = box.left + box.width * dx;
      const y = box.top + box.height * dy;
      const hit = hitAt(x, y);
      if (!hit || !contains(card, hit) || insideControl(hit)) continue;

      if (!checkAt(card, box, x, y, `${name} · surrounding card`, expect.surface)) continue;
      sampledCards.add(card);
      return;
    }
  }

  // Items in a nested or separately declared container belong to that container.
  function owns(scope: Element, control: Element, scopes: Element[]): boolean {
    for (let ancestor: Element | null = control; ancestor; ancestor = composedParent(ancestor)) {
      if (ancestor === scope || scopes.includes(ancestor)) return true;
      if (ancestor.matches(itemContainer) || declared(ancestor)) return false;
    }
    return false;
  }

  function visibleBox(control: Element) {
    const box = control.getBoundingClientRect();
    return box.width && box.height && getComputedStyle(control).visibility === "visible"
      ? box
      : null;
  }

  function samplePositions(control: Element, box: DOMRect) {
    const positions: [string, number, number][] = [
      ["center", box.left + box.width / 2, box.top + box.height / 2],
      ["leading edge", box.left + Math.min(3, box.width / 4), box.top + box.height / 2],
      ["trailing edge", box.right - Math.min(3, box.width / 4), box.top + box.height / 2],
    ];
    const icon = control.querySelector("svg, [data-icon]")?.getBoundingClientRect();
    if (icon?.width && icon.height) {
      positions.push(["icon", icon.left + icon.width / 2, icon.top + icon.height / 2]);
    }
    return positions;
  }

  function sampleControl(
    control: Element,
    box: DOMRect,
    positions: ReturnType<typeof samplePositions>,
    kind: ReturnType<typeof kindFor>,
  ) {
    controls++;
    const name =
      control.getAttribute("aria-label")?.trim() ||
      composedText(control).trim().replace(/\s+/g, " ").slice(0, 60) ||
      control.getAttribute("name") ||
      `${kind} ${controls}`;

    for (const [position, x, y] of positions) {
      checkAt(control, box, x, y, `${name} · ${position}`, expect[kind]);
    }
    return name;
  }

  function sampleViewport() {
    for (const control of query(document, interactive)) {
      const box = visibleBox(control);
      if (!box) continue;
      const positions = samplePositions(control, box);
      const kind = kindFor(control);
      // A disabled control without pointer events shows the cursor of the element behind it.
      const passesThrough =
        kind === "disabled" && getComputedStyle(control).pointerEvents === "none";
      if (
        !positions.some(([, x, y]) => {
          const hit = hitAt(x, y);
          return hit && (contains(control, hit) || (passesThrough && contains(hit, control)));
        })
      )
        continue;
      if (controls >= maxControls) {
        truncated = true;
        break;
      }
      sampleCard(control, sampleControl(control, box, positions, kind));
    }
    return { unknownItemCount: false };
  }

  function menuCoverage(container: Element, ownControls: Element[]) {
    const options = ownControls.map((element) => ({
      element,
      size: Number(element.getAttribute("aria-setsize")),
    }));
    // aria-setsize and aria-posinset describe the set in one container, such as a listbox or a group.
    // Each container's largest declared set is counted separately and the totals are added up.
    // Some sectioned lists, such as virtualized sections, put a list-wide size on the options of every group.
    // Groups in one menu or listbox that declare the same size therefore count as one set.
    const setContainer = (item: Element) => {
      let element = composedParent(item);
      while (
        element &&
        element !== container &&
        !element.matches('[role="menu"], [role="listbox"], [role="group"]')
      ) {
        element = composedParent(element);
      }
      return element ?? container;
    };
    const sets = new Map<Element, Map<number, Element[]>>();
    for (const [owner, group] of Map.groupBy(options, ({ element }) => setContainer(element))) {
      const positives = group
        .map(({ size }) => size)
        .filter((size) => Number.isSafeInteger(size) && size > 0);
      if (!positives.length) continue;
      const declaredSize = Math.max(...positives);
      const list =
        owner !== container && owner.matches('[role="group"]') ? setContainer(owner) : owner;
      const bySize = sets.get(list) ?? new Map<number, Element[]>();
      sets.set(list, bySize);
      const elements = bySize.get(declaredSize) ?? [];
      for (const { element, size } of group) {
        if (size === declaredSize) elements.push(element);
      }
      bySize.set(declaredSize, elements);
    }
    let declaredItems: number | undefined;
    let renderedSetItems = 0;
    for (const [declaredSize, declaredElements] of [...sets.values()].flatMap((bySize) => [
      ...bySize,
    ])) {
      const positionAttributes = declaredElements.map((element) =>
        element.getAttribute("aria-posinset"),
      );
      const positions = new Set(
        positionAttributes
          .map(Number)
          .filter(
            (position) =>
              Number.isSafeInteger(position) && position > 0 && position <= declaredSize,
          ),
      );
      declaredItems = (declaredItems ?? 0) + declaredSize;
      renderedSetItems += positionAttributes.some((position) => position !== null)
        ? positions.size
        : Math.min(declaredElements.length, declaredSize);
    }
    return {
      ...(declaredItems !== undefined && { declaredItems, renderedSetItems }),
      unknownItemCount: options.some(({ size }) => size === -1),
    };
  }

  function sampleMenu(container: Element, menu: MenuScope) {
    const scopes = menuScopes(container, menu);
    if (!scopes) return null;
    const candidates = menu.itemSelector ? `${interactive}, ${menu.itemSelector}` : interactive;
    const ownControls: Element[] = [];
    for (const control of query(container, candidates)) {
      if (!owns(container, control, scopes)) continue;
      const box = visibleBox(control);
      if (!box) continue;
      // Keep counting rendered options after the cursor sampling limit.
      ownControls.push(control);
      if (controls >= maxControls) {
        truncated = true;
        continue;
      }
      sampleControl(control, box, samplePositions(control, box), kindFor(control));
    }
    return menuCoverage(container, ownControls);
  }

  const coverage =
    menu && container instanceof Element ? sampleMenu(container, menu) : sampleViewport();
  if (!coverage) return null;
  return {
    checks,
    controls,
    truncated,
    issues,
    ...coverage,
    matches(index, element) {
      const target = targets[index];
      return target?.element === element && target.identity === fingerprint(element);
    },
    confirm(index, element) {
      if (targets[index]?.element !== element) return false;
      // The hover can add a tooltip or change a label. Later samples of this element, and of a card or control
      // around it, start from that state.
      for (const target of targets) {
        if (contains(target.element, element)) target.identity = fingerprint(target.element);
      }
      return true;
    },
  };
}

export async function discoverChecks(
  page: Page,
  options: DiscoveryOptions,
  menu?: MenuScope,
  menuSelectors: string[] = [],
) {
  const collect: (options: SampleOptions & { countOnly?: false }) => BrowserDiscovery | null =
    sample;
  const sampleOptions = { ...options, menu, menuSelectors, waitId: crypto.randomUUID() };
  // Wait for readiness and collect the candidates in the same browser evaluation.
  const snapshot =
    menu || options.ready !== undefined
      ? await page.waitForFunction(collect, sampleOptions).catch((error: unknown) => {
          if (menu) throw error;
          const message = error instanceof Error ? error.message : String(error);
          throw new Error(
            `discovery.ready ${options.ready} did not match exactly one visible element: ${message}`,
          );
        })
      : await page.evaluateHandle(collect, sampleOptions);
  try {
    const data = await snapshot.evaluate((sampled) => {
      if (!sampled) return null;
      const {
        checks,
        controls,
        truncated,
        declaredItems,
        renderedSetItems,
        unknownItemCount,
        issues,
      } = sampled;
      return {
        checks,
        controls,
        truncated,
        declaredItems,
        renderedSetItems,
        unknownItemCount,
        issues,
      };
    });
    if (!data) throw new Error("The page was unavailable during discovery");
    return { ...data, checks: await uniqueSelectors(page, snapshot, data.checks), snapshot };
  } catch (error) {
    await snapshot.dispose();
    throw error;
  }
}

// Counts menu and readiness matches with the same query that discovery uses.
export async function countMenuMatches(page: Page, menu: MenuScope): Promise<MatchCounts> {
  const count: (options: SampleOptions & { countOnly: true; menu: MenuScope }) => MatchCounts =
    sample;
  return page.evaluate(count, {
    maxControls: 1,
    expect: {},
    menu,
    menuSelectors: [],
    countOnly: true as const,
  });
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
    const position = await page
      .locator(check.selector)
      .evaluateAll(
        (elements, target) =>
          elements.length > 1
            ? elements.findIndex((element) => target.snapshot?.matches(target.index, element))
            : -1,
        { snapshot, index },
      );
    unique.push(
      position < 0
        ? check
        : { ...check, selector: `${check.selector} >> nth=${position}`, unstableSelector: true },
    );
  }
  return unique;
}
