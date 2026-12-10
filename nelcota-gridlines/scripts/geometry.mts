export type MeasuredItem = {
  bounds: DOMRect;
  kind: "box" | "text" | "icon";
  label: string;
  key: string;
};

export type Geometry = ReturnType<typeof createGeometry>;

export function createGeometry() {
  function isTransparent(color: string): boolean {
    return !color || /rgba\(0, 0, 0, 0\)|transparent/.test(color);
  }

  function isVisible(element: Element): boolean {
    if (getComputedStyle(element).visibility !== "visible") return false;
    for (let ancestor: Element | null = element; ancestor;) {
      if (Number(getComputedStyle(ancestor).opacity) === 0) return false;
      const root = ancestor.getRootNode();
      ancestor = ancestor.assignedSlot ?? ancestor.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
    }
    return true;
  }

  function isIgnored(element: Element): boolean {
    return element.closest(".sr-only, [data-gridline], canvas") !== null;
  }

  function elementName(element: Element): string {
    return (
      element.getAttribute("aria-label") ||
      element.querySelector("h1, h2, h3, [role='heading']")?.textContent?.trim().slice(0, 30) ||
      element.getAttribute("data-slot") ||
      element.tagName.toLowerCase()
    );
  }

  function elementKey(element: Element, content = element.textContent?.trim()): string {
    if (element.id) return JSON.stringify(["id", element.id]);
    const label = element.getAttribute("aria-label") || content;
    return JSON.stringify([element.tagName, element.getAttribute("data-slot"), label || ""]);
  }

  function ambiguousKeys(keys: Iterable<string>): Set<string> {
    const seen = new Set<string>();
    const ambiguous = new Set<string>();
    for (const key of keys) {
      if (seen.has(key)) ambiguous.add(key);
      seen.add(key);
    }
    return ambiguous;
  }

  // SVG ink uses the drawn shape's bounds and stroke, including its inset within the viewBox.
  function inkBounds(element: Element): DOMRect {
    const bounds = element.getBoundingClientRect();
    if (!(element instanceof SVGSVGElement)) return bounds;

    try {
      const shape = element.getBBox();
      const matrix = element.getScreenCTM();
      if (!matrix || !shape.width || !shape.height) return bounds;

      const stroked = element.querySelector("[stroke-width]") || element;
      const style = getComputedStyle(stroked);
      const halfStroke = style.stroke === "none" ? 0 : (parseFloat(style.strokeWidth) || 0) / 2;

      const left = matrix.a * (shape.x - halfStroke) + matrix.e;
      const right = matrix.a * (shape.x + shape.width + halfStroke) + matrix.e;
      const top = matrix.d * (shape.y - halfStroke) + matrix.f;
      const bottom = matrix.d * (shape.y + shape.height + halfStroke) + matrix.f;

      return new DOMRect(left, top, right - left, bottom - top);
    } catch {
      return bounds;
    }
  }

  function isBox(element: Element): boolean {
    // Tabs are analysed as text even if they have a fill.
    if (element.matches('[role="tab"], [role="tablist"], [data-slot="tabs-indicator"]'))
      return false;
    if (/^(TR|TD|TH|TBODY|THEAD|TABLE)$/.test(element.tagName)) return false;

    const style = getComputedStyle(element);
    const fill = !isTransparent(style.backgroundColor);
    const border = (["Left", "Right", "Top", "Bottom"] as const).every(
      (side) =>
        parseFloat(style[`border${side}Width`]) > 0 && !isTransparent(style[`border${side}Color`]),
    );
    const shadow = Boolean(style.boxShadow) && style.boxShadow !== "none";

    return fill || border || shadow;
  }

  function outerBox(element: Element | null, container: Element, containerBounds: DOMRect) {
    let box: Element | null = null;

    for (
      let ancestor = element;
      ancestor && ancestor !== container;
      ancestor = ancestor.parentElement
    ) {
      const bounds = ancestor.getBoundingClientRect();

      if (bounds.width < containerBounds.width - 4 && bounds.height <= 64 && isBox(ancestor)) {
        box = ancestor;
      }
    }

    return box;
  }

  function rememberBox(box: Element, label: string, items: MeasuredItem[], seen: Set<Element>) {
    if (seen.has(box)) return;

    seen.add(box);
    items.push({ bounds: box.getBoundingClientRect(), kind: "box", label, key: elementKey(box) });
  }

  function readText(
    container: Element,
    bounds: DOMRect,
    items: MeasuredItem[],
    seen: Set<Element>,
  ) {
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);

    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.trim();
      const element = node.parentElement;
      if (!text || !element || isIgnored(element) || !isVisible(element)) continue;

      const box = outerBox(element, container, bounds);
      const label = text.slice(0, 18);

      if (box) {
        rememberBox(box, `[${label}]`, items, seen);
        continue;
      }

      const range = document.createRange();
      range.selectNodeContents(node);

      for (const textBounds of range.getClientRects()) {
        if (textBounds.width > 1) {
          items.push({ bounds: textBounds, kind: "text", label, key: elementKey(element, text) });
        }
      }
    }
  }

  function readIcons(
    container: Element,
    bounds: DOMRect,
    items: MeasuredItem[],
    seen: Set<Element>,
  ) {
    const icons = container.querySelectorAll("svg, img, input, [role='checkbox'], [role='switch']");

    for (const icon of icons) {
      if (isIgnored(icon) || !isVisible(icon) || icon.parentElement?.closest("svg")) continue;

      const iconBounds = icon.getBoundingClientRect();
      if (iconBounds.width < 6 || iconBounds.width > 64 || iconBounds.height > 64) continue;

      const box = outerBox(icon.parentElement, container, bounds);

      if (box) {
        rememberBox(box, "[icon]", items, seen);
        continue;
      }

      items.push({
        bounds: inkBounds(icon),
        kind: "icon",
        label: `<${icon.tagName.toLowerCase()}>`,
        key: elementKey(icon, icon.closest("button, a")?.textContent?.trim()),
      });
    }
  }

  function readItems(container: Element, bounds: DOMRect): MeasuredItem[] {
    const items: MeasuredItem[] = [];
    const seen = new Set<Element>();

    readText(container, bounds, items, seen);
    readIcons(container, bounds, items, seen);

    return items.filter(
      ({ bounds: item }) =>
        item.height > 0 &&
        item.left >= bounds.left - 1 &&
        item.right <= bounds.right + 1 &&
        item.top >= bounds.top - 1 &&
        item.bottom <= bounds.bottom + 1,
    );
  }

  function inFlowBounds(element: Element): DOMRect | undefined {
    const bounds = element.getBoundingClientRect();
    const { position } = getComputedStyle(element);

    if (!bounds.width || !bounds.height || position === "absolute" || position === "fixed") return;
    if (isIgnored(element) || !isVisible(element)) return;

    return bounds;
  }

  function flexRowCentres(container: Element): { x: number; y: number; key: string }[] {
    const { display, flexDirection, flexWrap, writingMode } = getComputedStyle(container);

    if (display !== "flex" && display !== "inline-flex") return [];
    if (!flexDirection.startsWith("row") || flexWrap !== "nowrap") return [];
    if (writingMode !== "horizontal-tb") return [];

    const centres: { x: number; y: number; key: string }[] = [];

    for (const child of container.children) {
      const bounds = inFlowBounds(child);
      if (bounds) centres.push({
        x: (bounds.left + bounds.right) / 2,
        y: (bounds.top + bounds.bottom) / 2,
        key: elementKey(child),
      });
    }

    return centres;
  }

  return { elementName, elementKey, ambiguousKeys, isVisible, readItems, inFlowBounds, flexRowCentres };
}
