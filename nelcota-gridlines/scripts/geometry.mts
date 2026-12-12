export type MeasuredItem = {
  element: Element;
  bounds: DOMRect;
  kind: "box" | "text" | "icon";
  label: string;
  optical?: true;
  key: string;
};

export type FlexLine = {
  items: MeasuredItem[];
  centres: { x: number; y: number; key: string }[];
};

export type Geometry = ReturnType<typeof createGeometry>;

export function createGeometry() {
  const roots: (Document | ShadowRoot)[] = [document];
  for (const root of roots) {
    for (const element of root.querySelectorAll("*")) {
      if (element.shadowRoot) roots.push(element.shadowRoot);
    }
  }

  function query(selector: string): Element[] {
    return roots.flatMap((root) => [...root.querySelectorAll(selector)]);
  }

  function composedParent(element: Element): Element | null {
    const root = element.getRootNode();
    return (
      element.assignedSlot ??
      element.parentElement ??
      (root instanceof ShadowRoot ? root.host : null)
    );
  }

  function composedChildren(element: Element): Node[] {
    if (element instanceof HTMLSlotElement) {
      const assigned = element.assignedNodes();
      if (assigned.length) return assigned;
    }
    return [...(element.shadowRoot ?? element).childNodes];
  }

  function* renderedNodes(container: Element): Generator<Node> {
    if (getComputedStyle(container).contentVisibility === "hidden") return;
    for (const node of composedChildren(container)) {
      if (node instanceof Element && (isIgnored(node) || getComputedStyle(node).display === "none"))
        continue;
      yield node;
      if (node instanceof Element) yield* renderedNodes(node);
    }
  }

  function* flowChildren(container: Element): Generator<Element> {
    for (const node of composedChildren(container)) {
      if (!(node instanceof Element) || isIgnored(node)) continue;
      if (getComputedStyle(node).display === "contents") yield* flowChildren(node);
      else yield node;
    }
  }

  // Computed colors end with a zero alpha when fully transparent, whatever their channels:
  // rgba(255, 255, 255, 0), oklch(0.9 0.1 200 / 0) or color(srgb 1 1 1 / 0).
  function isTransparent(color: string): boolean {
    const value = color.trim();
    return (
      !value ||
      value === "transparent" ||
      /^rgba\([^)]*,\s*0(?:\.0*)?\)$/.test(value) ||
      /\/\s*0(?:\.0*)?%?\s*\)$/.test(value)
    );
  }

  // A shadow layer paints only with a visible color and a non-zero offset, blur or spread.
  function hasShadow(shadow: string): boolean {
    if (!shadow || shadow === "none") return false;
    return shadow.split(/,(?![^(]*\))/).some((layer) => {
      const color = /^\s*([a-z-]+\([^)]*\)|[a-z]+)/i.exec(layer)?.[1];
      const lengths = layer.match(/-?[\d.]+px/g) ?? [];
      return (
        (color === undefined || !isTransparent(color)) &&
        lengths.some((length) => parseFloat(length) !== 0)
      );
    });
  }

  function isVisible(element: Element): boolean {
    if (getComputedStyle(element).visibility !== "visible") return false;
    for (let ancestor: Element | null = element; ancestor; ancestor = composedParent(ancestor)) {
      const style = getComputedStyle(ancestor);
      // content-visibility hides descendants while the element's own box still paints.
      if (
        Number(style.opacity) === 0 ||
        (ancestor !== element && style.contentVisibility === "hidden")
      )
        return false;
    }
    return true;
  }

  function isIgnored(element: Element): boolean {
    for (let ancestor: Element | null = element; ancestor; ancestor = composedParent(ancestor)) {
      if (ancestor.matches("canvas")) return true;
    }
    return false;
  }

  type Clip = { left: number; top: number; right: number; bottom: number };

  // `clip: rect(top, right, bottom, left)` applies to absolute and fixed boxes, from their border box.
  function clipRect(style: CSSStyleDeclaration, box: DOMRect): Clip | undefined {
    if (style.position !== "absolute" && style.position !== "fixed") return;
    const sides = /^rect\((.*)\)$/
      .exec(style.clip.trim())?.[1]
      ?.trim()
      .split(/\s*,\s*|\s+/);
    if (sides?.length !== 4) return;
    const [top, right, bottom, left] = sides.map((side) =>
      side === "auto" ? undefined : parseFloat(side),
    );
    return {
      left: box.left + (left ?? 0),
      top: box.top + (top ?? 0),
      right: right === undefined ? box.right : box.left + right,
      bottom: bottom === undefined ? box.bottom : box.top + bottom,
    };
  }

  // Splits on whitespace outside parentheses, so `calc(50% - 1px)` stays one value.
  function splitValues(value: string): string[] {
    const values: string[] = [];
    let depth = 0;
    let current = "";
    for (const character of value.trim()) {
      if (character === "(") depth++;
      else if (character === ")") depth--;
      if (/\s/.test(character) && depth === 0) {
        if (current) values.push(current);
        current = "";
      } else current += character;
    }
    if (current) values.push(current);
    return values;
  }

  // A length, percentage or `calc()` of lengths and percentages added or subtracted. Anything else is undefined.
  function resolveLength(value: string, size: number): number | undefined {
    const terms = (/^calc\((.*)\)$/.exec(value)?.[1] ?? value).trim().split(/\s+/);
    if (terms.length % 2 === 0) return;
    let total = 0;
    let sign = 1;
    for (const [index, term] of terms.entries()) {
      if (index % 2) {
        if (term !== "+" && term !== "-") return;
        sign = term === "-" ? -1 : 1;
        continue;
      }
      const match = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(px|%)?$/i.exec(term);
      if (!match?.[1]) return;
      const number = parseFloat(match[1]);
      if (!match[2] && number !== 0) return;
      total += sign * (match[2] === "%" ? (number / 100) * size : number);
    }
    return total;
  }

  // `clip-path: inset(...)` from the border box. Other shapes, and insets that cannot be resolved, are unclipped.
  function insetRect(style: CSSStyleDeclaration, box: DOMRect): Clip | undefined {
    const inset = /^inset\((.*)\)$/.exec(style.clipPath.trim())?.[1];
    if (!inset) return;
    const [top = "0", right = top, bottom = top, left = right] = splitValues(
      inset.split(/\s+round\s+/)[0]!,
    );
    const sides = [
      resolveLength(top, box.height),
      resolveLength(right, box.width),
      resolveLength(bottom, box.height),
      resolveLength(left, box.width),
    ];
    if (sides.some((side) => side === undefined)) return;
    const [topPx = 0, rightPx = 0, bottomPx = 0, leftPx = 0] = sides;
    return {
      left: box.left + leftPx,
      top: box.top + topPx,
      right: box.right - rightPx,
      bottom: box.bottom - bottomPx,
    };
  }

  // The root's overflow, and the body's when the root's is visible, goes to the viewport and clips nothing here.
  function clipsOverflow(element: Element): boolean {
    const { documentElement, body } = element.ownerDocument;
    if (element === documentElement) return false;
    if (element !== body) return true;
    const root = getComputedStyle(documentElement);
    return root.overflowX !== "visible" || root.overflowY !== "visible";
  }

  // The overflow clip of a box, extended by `overflow-clip-margin` from its reference box for `overflow: clip`.
  function overflowClip(style: CSSStyleDeclaration, box: DOMRect): Clip {
    const margin = style.overflowClipMargin ?? "";
    const clips = style.overflowX === "clip" || style.overflowY === "clip";
    const px = (value: string) => parseFloat(value) || 0;
    const distance = clips ? px(/-?[\d.]+px/.exec(margin)?.[0] ?? "0") : 0;
    const reference = clips
      ? (/content-box|padding-box|border-box/.exec(margin)?.[0] ?? "padding-box")
      : "padding-box";
    const inset = (side: "Left" | "Right" | "Top" | "Bottom") =>
      reference === "border-box"
        ? 0
        : px(style[`border${side}Width`]) +
          (reference === "content-box" ? px(style[`padding${side}`]) : 0);
    return {
      left: box.left + inset("Left") - distance,
      top: box.top + inset("Top") - distance,
      right: box.right - inset("Right") + distance,
      bottom: box.bottom - inset("Bottom") + distance,
    };
  }

  // Popovers, modal dialogs and fullscreen elements render in the top layer, above every ancestor's clip.
  function isTopLayer(element: Element): boolean {
    return [":popover-open", ":modal", ":fullscreen"].some((selector) => {
      try {
        return element.matches(selector);
      } catch {
        return false;
      }
    });
  }

  function containsFixed(style: CSSStyleDeclaration): boolean {
    return (
      style.transform !== "none" ||
      style.translate !== "none" ||
      style.rotate !== "none" ||
      style.scale !== "none" ||
      style.perspective !== "none" ||
      style.filter !== "none" ||
      (style.backdropFilter ?? "none") !== "none" ||
      /transform|perspective|filter|translate|rotate|scale/.test(style.willChange) ||
      /paint|layout|strict|content/.test(style.contain) ||
      (style.containerType || "normal") !== "normal"
    );
  }

  // Whether `rect` survives the overflow, `clip` and `clip-path: inset()` of `element` and its ancestors:
  // "clipped" when an ancestor's overflow that itself renders cuts it away, as in a scroller, and "hidden"
  // otherwise. `contents` applies the element's own overflow, as for its text. An absolute or fixed box
  // escapes the overflow of ancestors outside its containing block, and a top-layer box escapes them all.
  function renderedArea(
    element: Element,
    rect: DOMRect,
    contents: boolean,
  ): "rendered" | "clipped" | "hidden" {
    const area: Clip = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
    const intersect = (clip: Clip | undefined, x = true, y = true) => {
      if (!clip) return;
      if (x)
        [area.left, area.right] = [
          Math.max(area.left, clip.left),
          Math.min(area.right, clip.right),
        ];
      if (y)
        [area.top, area.bottom] = [
          Math.max(area.top, clip.top),
          Math.min(area.bottom, clip.bottom),
        ];
    };
    // A hairline that is 1 px wide on its own, such as a divider, still renders.
    const removed = () => {
      const width = area.right - area.left;
      const height = area.bottom - area.top;
      return (
        width <= 0 ||
        height <= 0 ||
        (width <= 1 && width < rect.width) ||
        (height <= 1 && height < rect.height)
      );
    };
    let escaping: "none" | "absolute" | "fixed" = "none";

    for (let ancestor: Element | null = element; ancestor; ancestor = composedParent(ancestor)) {
      const style = getComputedStyle(ancestor);
      const box = ancestor.getBoundingClientRect();
      if (
        ancestor !== element &&
        (containsFixed(style) || (escaping === "absolute" && style.position !== "static"))
      ) {
        escaping = "none";
      }

      if (
        (ancestor !== element || contents) &&
        escaping === "none" &&
        clipsOverflow(ancestor) &&
        style.display !== "inline" &&
        style.display !== "contents"
      ) {
        intersect(
          overflowClip(style, box),
          style.overflowX !== "visible",
          style.overflowY !== "visible",
        );
        if (removed()) {
          return box.width > 1 &&
            box.height > 1 &&
            renderedArea(ancestor, box, false) === "rendered"
            ? "clipped"
            : "hidden";
        }
      }
      intersect(clipRect(style, box));
      intersect(insetRect(style, box));
      if (removed()) return "hidden";
      if (isTopLayer(ancestor)) break;

      if (style.position === "fixed") escaping = "fixed";
      else if (style.position === "absolute" && escaping === "none") escaping = "absolute";
    }
    return "rendered";
  }

  function rendersArea(element: Element, rect: DOMRect, contents: boolean): boolean {
    return renderedArea(element, rect, contents) === "rendered";
  }

  function elementName(element: Element): string {
    return (
      element.getAttribute("aria-label") ||
      element.querySelector("h1, h2, h3, [role='heading']")?.textContent?.trim().slice(0, 30) ||
      element.getAttribute("data-slot") ||
      element.tagName.toLowerCase()
    );
  }

  function localKey(element: Element, content = element.textContent?.trim()): string {
    if (element.id) return JSON.stringify(["id", element.id]);
    const label = element.getAttribute("aria-label") || content;
    return JSON.stringify([element.tagName, element.getAttribute("data-slot"), label || ""]);
  }

  function elementKey(element: Element, content = element.textContent?.trim()): string {
    const key = localKey(element, content);
    const hosts: string[] = [];
    for (
      let root = element.getRootNode();
      root instanceof ShadowRoot;
      root = root.host.getRootNode()
    ) {
      hosts.unshift(localKey(root.host, elementName(root.host)));
    }
    return hosts.length ? JSON.stringify(["shadow", hosts, key]) : key;
  }

  function visibleBounds(element: Element): DOMRect | undefined {
    const bounds = element.getBoundingClientRect();
    return bounds.width > 0 &&
      bounds.height > 0 &&
      isVisible(element) &&
      !isIgnored(element) &&
      rendersArea(element, bounds, false)
      ? bounds
      : undefined;
  }

  // Why `visibleBounds` found no bounds: "clipped" when an ancestor that renders, such as a scroller, cuts it away.
  function skipReason(element: Element): "clipped" | "hidden-or-boxless" {
    const bounds = element.getBoundingClientRect();
    return bounds.width > 0 &&
      bounds.height > 0 &&
      isVisible(element) &&
      !isIgnored(element) &&
      renderedArea(element, bounds, false) === "clipped"
      ? "clipped"
      : "hidden-or-boxless";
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
      if (!matrix) return bounds;

      const stroked = element.querySelector("[stroke-width]") || element;
      const style = getComputedStyle(stroked);
      const halfStroke = style.stroke === "none" ? 0 : (parseFloat(style.strokeWidth) || 0) / 2;

      const xs = [shape.x - halfStroke, shape.x + shape.width + halfStroke];
      const ys = [shape.y - halfStroke, shape.y + shape.height + halfStroke];
      if (xs[0] === xs[1] || ys[0] === ys[1]) return bounds;
      const corners = xs.flatMap((x) => ys.map((y) => new DOMPoint(x, y).matrixTransform(matrix)));
      const left = Math.min(...corners.map(({ x }) => x));
      const right = Math.max(...corners.map(({ x }) => x));
      const top = Math.min(...corners.map(({ y }) => y));
      const bottom = Math.max(...corners.map(({ y }) => y));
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
    return fill || border || hasShadow(style.boxShadow);
  }

  function outerBox(element: Element | null, container: Element, containerBounds: DOMRect) {
    let box: Element | null = null;

    for (
      let ancestor = element;
      ancestor && ancestor !== container;
      ancestor = composedParent(ancestor)
    ) {
      const bounds = ancestor.getBoundingClientRect();

      if (
        bounds.width > 0 &&
        bounds.width < containerBounds.width - 4 &&
        bounds.height > 0 &&
        bounds.height <= 64 &&
        isBox(ancestor)
      ) {
        box = ancestor;
      }
    }

    return box;
  }

  function rememberBox(box: Element, label: string, items: MeasuredItem[], seen: Set<Element>) {
    if (seen.has(box)) return;

    seen.add(box);
    items.push({
      element: box,
      bounds: box.getBoundingClientRect(),
      kind: "box",
      label,
      key: elementKey(box),
    });
  }

  let pen: CanvasRenderingContext2D | null | undefined;
  function textInk(element: Element, text: string, bounds: DOMRect): DOMRect | undefined {
    const style = getComputedStyle(element);
    if (style.writingMode !== "horizontal-tb" || style.textTransform !== "none" || !style.font)
      return;
    pen ??= document.createElement("canvas").getContext("2d");
    if (!pen) return;
    pen.font = style.font;
    pen.direction = style.direction === "rtl" ? "rtl" : "ltr";
    pen.textAlign = "left";
    const metrics = pen.measureText(text);
    const width = metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight;
    // Canvas cannot reliably reproduce wrapping, scaling or custom letter spacing.
    if (!(width > 0) || Math.abs(metrics.width - bounds.width) > 1) return;
    return new DOMRect(
      bounds.left - metrics.actualBoundingBoxLeft,
      bounds.top,
      width,
      bounds.height,
    );
  }

  function readText(
    nodes: Node[],
    container: Element,
    bounds: DOMRect,
    items: MeasuredItem[],
    seen: Set<Element>,
    optical: boolean,
  ) {
    for (const node of nodes) {
      if (!(node instanceof Text)) continue;
      const text = node.textContent?.trim();
      const element =
        node.assignedSlot ??
        node.parentElement ??
        (node.parentNode instanceof ShadowRoot ? node.parentNode.host : null);
      if (!text || !element || isIgnored(element) || !isVisible(element)) continue;

      const range = document.createRange();
      range.selectNodeContents(node);
      const rendered = [...range.getClientRects()].filter((textBounds) =>
        rendersArea(element, textBounds, true),
      );
      if (!rendered.length) continue;

      const box = outerBox(element, container, bounds);
      const label = text.slice(0, 18);

      if (box) {
        rememberBox(box, `[${label}]`, items, seen);
        continue;
      }

      for (const textBounds of rendered) {
        if (textBounds.width > 1) {
          const ink =
            optical && rendered.length === 1 ? textInk(element, text, textBounds) : undefined;
          items.push({
            element,
            bounds: ink ?? textBounds,
            kind: "text",
            label,
            key: elementKey(element, text),
            ...(ink && { optical: true }),
          });
        }
      }
    }
  }

  function readIcons(
    nodes: Node[],
    container: Element,
    bounds: DOMRect,
    items: MeasuredItem[],
    seen: Set<Element>,
  ) {
    for (const icon of nodes) {
      if (
        !(icon instanceof Element) ||
        !icon.matches("svg, img, input, [role='checkbox'], [role='switch']")
      )
        continue;
      if (isIgnored(icon) || !isVisible(icon) || icon.parentElement?.closest("svg")) continue;

      const iconBounds = icon.getBoundingClientRect();
      if (iconBounds.width < 6 || iconBounds.width > 64 || iconBounds.height > 64) continue;
      if (!rendersArea(icon, iconBounds, false)) continue;

      const box = outerBox(composedParent(icon), container, bounds);

      if (box) {
        rememberBox(box, "[icon]", items, seen);
        continue;
      }

      items.push({
        element: icon,
        bounds: inkBounds(icon),
        kind: "icon",
        label: `<${icon.tagName.toLowerCase()}>`,
        key: elementKey(icon, icon.closest("button, a")?.textContent?.trim()),
      });
    }
  }

  function readItems(container: Element, bounds: DOMRect, optical = false): MeasuredItem[] {
    const items: MeasuredItem[] = [];
    const seen = new Set<Element>();

    const nodes = [...renderedNodes(container)];
    readText(nodes, container, bounds, items, seen, optical);
    readIcons(nodes, container, bounds, items, seen);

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
    const { position } = getComputedStyle(element);
    if (position === "absolute" || position === "fixed") return;
    return visibleBounds(element);
  }

  function flexRows(container: Element, items: MeasuredItem[]): FlexLine[] {
    const { display, flexDirection, flexWrap, writingMode, direction } =
      getComputedStyle(container);
    if (
      (display !== "flex" && display !== "inline-flex") ||
      !flexDirection.startsWith("row") ||
      writingMode !== "horizontal-tb"
    )
      return [];

    const children = [...flowChildren(container)]
      .flatMap((child) => {
        const bounds = inFlowBounds(child);
        if (!bounds) return [];
        const style = getComputedStyle(child);
        return [{ child, bounds, style, order: Number(style.order) }];
      })
      .toSorted((a, b) => a.order - b.order);
    const offsetParent =
      children[0]?.child instanceof HTMLElement ? children[0].child.offsetParent : undefined;
    const sharedLayoutOrigin =
      offsetParent !== undefined &&
      children.every(
        ({ child }) => child instanceof HTMLElement && child.offsetParent === offsetParent,
      );
    const rtl = (direction === "rtl") !== (flexDirection === "row-reverse");
    const lines: FlexLine[] = [];
    const lineByChild = new Map<Element, FlexLine>();
    let last: { start: number; end: number; low: number; high: number } | undefined;
    let current: FlexLine | undefined;

    for (const { child, bounds, style } of children) {
      // Flex wrapping uses the outer main size. Measure deviation on the rendered border boxes.
      const layout =
        sharedLayoutOrigin && child instanceof HTMLElement
          ? new DOMRect(child.offsetLeft, child.offsetTop, child.offsetWidth, child.offsetHeight)
          : bounds;
      const margin = (value: string) => parseFloat(value) || 0;
      const left = layout.left - margin(style.marginLeft);
      const right = layout.right + margin(style.marginRight);
      const edges = {
        start: rtl ? -right : left,
        end: rtl ? -left : right,
        low: layout.top - margin(style.marginTop),
        high: layout.bottom + margin(style.marginBottom),
      };
      const wraps =
        flexWrap !== "nowrap" &&
        last &&
        (edges.start <= last.start ||
          (edges.start < last.end && (edges.low >= last.high || edges.high <= last.low)));
      if (!current || wraps) {
        current = { items: [], centres: [] };
        lines.push(current);
      }
      lineByChild.set(child, current);
      current.centres.push({
        x: (bounds.left + bounds.right) / 2,
        y: (bounds.top + bounds.bottom) / 2,
        key: elementKey(child),
      });
      last = edges;
    }

    for (const item of items) {
      for (
        let element: Element | null = item.element;
        element && element !== container;
        element = composedParent(element)
      ) {
        const line = lineByChild.get(element);
        if (!line) continue;
        line.items.push(item);
        break;
      }
    }
    const withoutItems = new Set(lines.filter((line) => !line.items.length));
    for (const { child, bounds } of children) {
      const line = lineByChild.get(child);
      if (line && withoutItems.has(line)) {
        line.items.push({
          element: child,
          bounds,
          kind: "box",
          label: elementName(child),
          key: elementKey(child),
        });
      }
    }
    return lines;
  }

  return {
    query,
    composedParent,
    flowChildren,
    elementName,
    elementKey,
    ambiguousKeys,
    visibleBounds,
    skipReason,
    readItems,
    inFlowBounds,
    flexRows,
    inkBounds,
    roots,
  };
}
