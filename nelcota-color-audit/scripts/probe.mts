import type { Page } from "playwright";

export type Rgba = [number, number, number, number];
export type Box = { x: number; y: number; width: number; height: number };
export type Bin = { color: [number, number, number]; count: number };
export type Side = {
  side: "top" | "right" | "bottom" | "left";
  width: number;
  style: string;
  color: Rgba;
};
export type Shadow = { color: Rgba; spread: number; inset: boolean };
/** The nearest ancestor that paints an opaque background, with the opacity it and its own ancestors apply. */
export type Group = { opacity: number; background: Rgba };

type Base = {
  key: string;
  id: number;
  selector: string;
  label: string;
  box: Box;
  exempt: string | null;
};
export type TextItem = Base & {
  kind: "text" | "placeholder" | "value";
  rects: Box[];
  color: Rgba;
  /** Opacity applied to the text alone, over the background that `group` paints. */
  opacity: number;
  /** Set when that background is itself faded, so the capture already shows it faded. */
  group: Group | null;
  fontSize: number;
  fontWeight: number;
  approximate: string[];
  unmeasured: string | null;
};
export type BoundaryItem = Base & {
  kind: "boundary";
  borders: Side[];
  shadows: Shadow[];
  opacity: number;
};
export type IconItem = Base & {
  kind: "icon";
  paints: Rgba[];
  group: Group | null;
  gradient: boolean;
  approximate: string[];
};
export type Item = TextItem | BoundaryItem | IconItem;
export type Pending = {
  key: string;
  selector: string;
  label: string;
  reason: "offscreen" | "covered";
};
export type Chrome = {
  box: Box;
  opacity: number;
  outline: { style: string; width: number; offset: number; color: Rgba };
  shadows: Shadow[];
  borders: Side[];
  background: Rgba;
};
export type Candidate = { id: number; selector: string; label: string; represents: number };
export type SampleRequest = { key: string; boxes: Box[]; ring?: number };
export type CollectOptions = {
  scope: string;
  ignore: string[];
  within: number | null;
  skip: string[];
};

/**
 * Runs in the page. Keeps element identities for the whole audit, reads computed colors,
 * hides text for background captures, and samples pixels from the last capture.
 */
function installColorProbe() {
  const identities = new WeakMap<Element, number>();
  const elements = new Map<number, Element>();
  const icons = new Map<number, Element>();
  let nextId = 0;
  let image: ImageData | null = null;
  const hideAttribute = "data-nelcota-color-hide";
  const overlayAttribute = "data-nelcota-color-overlay";

  const freeze = new CSSStyleSheet();
  freeze.replaceSync("*, *::before, *::after { transition: none !important; }");
  const hide = new CSSStyleSheet();
  // Hide glyphs without changing currentColor backgrounds, borders, shadows or SVG paints.
  hide.replaceSync(`
    *, *::before, *::after, *::placeholder, *::marker {
      -webkit-text-fill-color: transparent !important;
      text-shadow: none !important;
      caret-color: transparent !important;
      text-decoration-color: transparent !important;
      -webkit-text-stroke-color: transparent !important;
    }
    [${hideAttribute}] * { visibility: hidden !important; }`);

  const canvas = new OffscreenCanvas(1, 1);
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  const resolved = new Map<string, Rgba>();

  /** Resolves any CSS color syntax, including oklch() and color(), to sRGB channels and alpha. */
  function rgba(css: string): Rgba {
    const cached = resolved.get(css);
    if (cached) return cached;
    let result: Rgba = [0, 0, 0, 0];
    if (CSS.supports("color", css)) {
      const read = (base: string) => {
        context.globalCompositeOperation = "copy";
        context.fillStyle = base;
        context.fillRect(0, 0, 1, 1);
        context.globalCompositeOperation = "source-over";
        context.fillStyle = css;
        context.fillRect(0, 0, 1, 1);
        return context.getImageData(0, 0, 1, 1).data;
      };
      const black = read("#000");
      const white = read("#fff");
      const channels = [0, 1, 2] as const;
      const alpha = Math.min(
        1,
        Math.max(
          0,
          channels.reduce<number>(
            (sum, i) => sum + 1 - ((white[i] ?? 0) - (black[i] ?? 0)) / 255,
            0,
          ) / 3,
        ),
      );
      if (alpha >= 0.004) {
        const [r, g, b] = channels.map((i) => Math.min(255, (black[i] ?? 0) / alpha));
        result = [r ?? 0, g ?? 0, b ?? 0, alpha];
      }
    }
    resolved.set(css, result);
    return result;
  }

  function identity(element: Element) {
    let id = identities.get(element);
    if (id === undefined) {
      id = ++nextId;
      identities.set(element, id);
      elements.set(id, element);
    }
    return id;
  }

  function roots() {
    const all: (Document | ShadowRoot)[] = [document];
    for (const root of all) {
      for (const element of root.querySelectorAll("*")) {
        if (element.shadowRoot) all.push(element.shadowRoot);
      }
    }
    return all;
  }

  function parent(element: Element) {
    const root = element.getRootNode();
    return (
      element.assignedSlot ??
      element.parentElement ??
      (root instanceof ShadowRoot ? root.host : null)
    );
  }

  function chain(element: Element) {
    const list: Element[] = [];
    for (let current: Element | null = element; current; current = parent(current))
      list.push(current);
    return list;
  }

  function containsComposed(ancestor: Element, node: Element) {
    return chain(node).includes(ancestor);
  }

  function adopt(sheet: CSSStyleSheet, on: boolean) {
    for (const root of roots()) {
      const sheets = root.adoptedStyleSheets.filter((item) => item !== sheet);
      root.adoptedStyleSheets = on ? [...sheets, sheet] : sheets;
    }
  }

  function segment(element: Element) {
    const root = element.getRootNode() as Document | ShadowRoot;
    if (element.id && root.querySelectorAll(`#${CSS.escape(element.id)}`).length === 1) {
      return { text: `#${CSS.escape(element.id)}`, stop: true };
    }
    const tag = element.localName;
    if (tag === "body" || tag === "html") return { text: tag, stop: true };
    // At the top of a shadow root the root itself holds the siblings, and the selector stops there.
    const container =
      element.parentElement ??
      (element.parentNode instanceof ShadowRoot ? element.parentNode : null);
    if (!container) return { text: tag, stop: true };
    const siblings = [...container.children].filter((child) => child.localName === tag);
    const text = siblings.length > 1 ? `${tag}:nth-of-type(${siblings.indexOf(element) + 1})` : tag;
    return { text, stop: container instanceof ShadowRoot };
  }

  /** A readable selector. Shadow boundaries use Playwright's `>>` chaining. */
  function describe(element: Element): string {
    const parts: string[] = [];
    let current: Element | null = element;
    while (current) {
      const { text, stop } = segment(current);
      parts.unshift(text);
      if (stop) break;
      current = current.parentElement;
    }
    const inner = parts.join(" > ");
    const root = element.getRootNode();
    return root instanceof ShadowRoot ? `${describe(root.host)} >> ${inner}` : inner;
  }

  /** Text content without the contents of nested text areas and selects, which hold values. */
  function readable(element: Element) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let text = "";
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.parentElement?.closest("textarea,select,script,style"))
        text += ` ${node.textContent ?? ""}`;
    }
    return text.trim();
  }

  /** The accessible name of a form field, never its value, which can be a password or personal data. */
  function fieldName(element: Element) {
    const root = element.getRootNode() as Document | ShadowRoot;
    const named = (element.getAttribute("aria-labelledby") ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .map((id) => {
        const source = root.getElementById(id);
        return source ? readable(source) : "";
      })
      .join(" ")
      .trim();
    const labels =
      element instanceof HTMLInputElement ||
      element instanceof HTMLTextAreaElement ||
      element instanceof HTMLSelectElement
        ? [...(element.labels ?? [])].map(readable).join(" ").trim()
        : "";
    const type = element.getAttribute("type");
    return (
      named ||
      element.getAttribute("aria-label") ||
      labels ||
      element.getAttribute("title") ||
      element.getAttribute("placeholder") ||
      element.getAttribute("name") ||
      (type ? `${element.localName}[type=${type}]` : element.localName)
    );
  }

  function label(element: Element, text?: string) {
    const value =
      text ??
      (element.matches("input,textarea,select")
        ? fieldName(element)
        : (element.getAttribute("aria-label") ??
          element.getAttribute("title") ??
          readable(element)));
    return value.trim().replace(/\s+/g, " ").slice(0, 60);
  }

  function toBox(rect: DOMRect | Box): Box {
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  }

  function clip(rect: Box): Box | null {
    const x0 = Math.max(0, rect.x);
    const y0 = Math.max(0, rect.y);
    const x1 = Math.min(innerWidth, rect.x + rect.width);
    const y1 = Math.min(innerHeight, rect.y + rect.height);
    return x1 - x0 >= 1 && y1 - y0 >= 1 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : null;
  }

  function union(rects: Box[]): Box {
    const x0 = Math.min(...rects.map(({ x }) => x));
    const y0 = Math.min(...rects.map(({ y }) => y));
    const x1 = Math.max(...rects.map(({ x, width }) => x + width));
    const y1 = Math.max(...rects.map(({ y, height }) => y + height));
    return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  }

  function visible(element: Element) {
    // An element with display: contents, such as a slot, has no box of its own, so checkVisibility()
    // reports it hidden. Its text is shown when it is visible and its nearest ancestor with a box is shown.
    if (getComputedStyle(element).display === "contents") {
      if (getComputedStyle(element).visibility !== "visible") return false;
      let box = parent(element);
      while (box && getComputedStyle(box).display === "contents") box = parent(box);
      return Boolean(box?.checkVisibility({ opacityProperty: true, contentVisibilityAuto: true }));
    }
    return element.checkVisibility({
      opacityProperty: true,
      visibilityProperty: true,
      contentVisibilityAuto: true,
    });
  }

  /** Visually hidden text, such as an sr-only label, is read by assistive technology but not shown. */
  function visuallyHidden(element: Element) {
    for (const current of chain(element).slice(0, 4)) {
      const style = getComputedStyle(current);
      // An element with display: contents has no box, so its empty rect says nothing about what it clips.
      if (style.display === "contents") continue;
      const rect = current.getBoundingClientRect();
      const tiny = rect.width <= 2 || rect.height <= 2;
      if (style.clip !== "auto" && ["absolute", "fixed"].includes(style.position)) return true;
      if (tiny && (style.overflow !== "visible" || style.clipPath !== "none")) return true;
    }
    return false;
  }

  function disabled(element: Element) {
    const label = element.closest("label");
    if (label?.control?.matches(":disabled")) return "The associated control is disabled.";
    return chain(element).some(
      (current) => current.matches(":disabled") || current.getAttribute("aria-disabled") === "true",
    )
      ? "Inactive controls are exempt from WCAG contrast."
      : null;
  }

  function inScope(element: Element, scope: string, ignore: string[]) {
    let inside = false;
    for (const current of chain(element)) {
      if (current.hasAttribute(overlayAttribute)) return false;
      if (ignore.some((selector) => current.matches(selector))) return false;
      if (current.matches(scope)) inside = true;
    }
    return inside;
  }

  function placement(element: Element, rects: Box[]) {
    const all = union(rects);
    const tall = all.height > innerHeight * 0.9;
    if (!tall && (all.y < -0.5 || all.y + all.height > innerHeight + 0.5))
      return { state: "offscreen" as const };
    const clipped = rects.map(clip).filter((rect): rect is Box => rect !== null);
    const first = clipped[0];
    if (!first) return { state: "offscreen" as const };
    const root = element.getRootNode() as Document | ShadowRoot;
    const hit = root.elementFromPoint(first.x + first.width / 2, first.y + first.height / 2);
    if (
      hit &&
      hit !== element &&
      !containsComposed(element, hit) &&
      !containsComposed(hit, element)
    ) {
      return { state: "covered" as const };
    }
    return { state: "ok" as const, rects: clipped };
  }

  function sides(style: CSSStyleDeclaration): Side[] {
    return (["top", "right", "bottom", "left"] as const).map((side) => ({
      side,
      width: parseFloat(style.getPropertyValue(`border-${side}-width`)) || 0,
      style: style.getPropertyValue(`border-${side}-style`),
      color: rgba(style.getPropertyValue(`border-${side}-color`)),
    }));
  }

  function edgeOpacity(element: Element) {
    return chain(element).reduce(
      (opacity, current) => opacity * parseFloat(getComputedStyle(current).opacity),
      1,
    );
  }

  function shadows(value: string): Shadow[] {
    if (!value || value === "none") return [];
    const layers: string[] = [];
    let depth = 0;
    let start = 0;
    for (let index = 0; index < value.length; index++) {
      const char = value[index];
      if (char === "(") depth++;
      else if (char === ")") depth--;
      else if (char === "," && depth === 0) {
        layers.push(value.slice(start, index));
        start = index + 1;
      }
    }
    layers.push(value.slice(start));
    return layers.map((layer) => {
      const inset = /\binset\b/.test(layer);
      const text = layer.replace(/\binset\b/, "").trim();
      const color = text.match(/^[a-z-]+\([^)]*\)|^[a-z]+/i)?.[0] ?? "transparent";
      const lengths =
        text
          .slice(color.length)
          .match(/-?[\d.]+px/g)
          ?.map(parseFloat) ?? [];
      return { color: rgba(color), spread: lengths[3] ?? 0, inset };
    });
  }

  function contentBox(element: Element, style: CSSStyleDeclaration): Box {
    const rect = element.getBoundingClientRect();
    const left = parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
    const right = parseFloat(style.borderRightWidth) + parseFloat(style.paddingRight);
    const top = parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop);
    const bottom = parseFloat(style.borderBottomWidth) + parseFloat(style.paddingBottom);
    const box = {
      x: rect.x + left,
      y: rect.y + top,
      width: rect.width - left - right,
      height: rect.height - top - bottom,
    };
    return box.width >= 2 && box.height >= 4 ? box : toBox(rect);
  }

  /**
   * Splits the opacity of an element and its ancestors at the nearest one that paints a background.
   * Opacity below it fades the content over that background. Opacity from it upward fades the background
   * too, and the capture already shows that, so it is returned as a group to apply only to the content.
   */
  function layers(element: Element, approximate: Set<string>, inner = 1) {
    let opacity = inner;
    let outer = 1;
    let painter: CSSStyleDeclaration | null = null;
    for (const current of chain(element)) {
      const own = getComputedStyle(current);
      if (!painter && (rgba(own.backgroundColor)[3] >= 0.01 || own.backgroundImage !== "none"))
        painter = own;
      if (painter) outer *= parseFloat(own.opacity);
      else opacity *= parseFloat(own.opacity);
      if (own.filter !== "none") approximate.add("filter");
      if (own.mixBlendMode !== "normal") approximate.add("mix-blend-mode");
    }
    if (outer >= 0.999) return { opacity: opacity * outer, group: null };
    const background = painter?.backgroundImage === "none" ? rgba(painter.backgroundColor) : null;
    if (background && background[3] >= 0.999)
      return { opacity, group: { opacity: outer, background } };
    // A faded gradient, image, or translucent color: what lies below it is unknown.
    approximate.add("opacity over a translucent background");
    return { opacity: opacity * outer, group: null };
  }

  function textStyle(element: Element, style: CSSStyleDeclaration, inner = 1) {
    const approximate = new Set<string>();
    if (style.textShadow !== "none") approximate.add("text-shadow");
    return {
      ...layers(element, approximate, inner),
      approximate: [...approximate],
      fontSize: parseFloat(style.fontSize),
      fontWeight: parseFloat(style.fontWeight) || 400,
    };
  }

  function hasVisibleText(element: Element) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const owner = node.parentElement;
      if (node.textContent?.trim() && owner && visible(owner) && !visuallyHidden(owner))
        return true;
    }
    return false;
  }

  function collect({ scope, ignore, within, skip }: CollectOptions) {
    const target = within === null ? null : (elements.get(within) ?? null);
    const skipped = new Set(skip);
    const items: Item[] = [];
    const pending: Pending[] = [];
    const eligible = (element: Element) =>
      (!target || containsComposed(target, element)) && inScope(element, scope, ignore);

    function place(key: string, element: Element, rects: Box[], text?: string) {
      if (skipped.has(key)) return null;
      const result = placement(element, rects);
      if (result.state !== "ok") {
        pending.push({
          key,
          selector: describe(element),
          label: label(element, text),
          reason: result.state,
        });
        return null;
      }
      return result.rects;
    }

    // Text nodes, grouped by the element that styles them.
    const groups = new Map<Element, Text[]>();
    for (const root of roots()) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (
        let node = walker.nextNode() as Text | null;
        node;
        node = walker.nextNode() as Text | null
      ) {
        // Slotted text inherits its colors from the slot in the shadow tree, not from the host.
        const owner = node.assignedSlot ?? node.parentElement;
        if (!owner || !node.data.trim() || owner instanceof SVGElement) continue;
        if (owner.closest("script,style,noscript,template,title,textarea,select,option")) continue;
        if (!eligible(owner)) continue;
        groups.set(owner, [...(groups.get(owner) ?? []), node]);
      }
    }

    const range = document.createRange();
    for (const [element, nodes] of groups) {
      const id = identity(element);
      const key = `text:${id}`;
      if (skipped.has(key) || !visible(element) || visuallyHidden(element)) continue;
      const rects = nodes
        .flatMap((node) => {
          range.selectNodeContents(node);
          return [...range.getClientRects()].map(toBox);
        })
        .filter(({ width, height }) => width >= 1 && height >= 1);
      if (!rects.length) continue;
      const text = nodes.map(({ data }) => data).join(" ");
      const style = getComputedStyle(element);
      const fill = rgba(style.webkitTextFillColor);
      const clippedBackground = [
        style.backgroundClip,
        style.getPropertyValue("-webkit-background-clip"),
      ].some((value) => value.includes("text"));
      const stroke =
        parseFloat(style.webkitTextStrokeWidth) > 0 ? rgba(style.webkitTextStrokeColor) : null;
      // Outline text has a transparent fill and is seen by its stroke.
      const color = fill[3] < 0.01 && stroke && stroke[3] >= 0.01 ? stroke : fill;
      // Text that nothing paints, such as a skeleton placeholder with a transparent color, cannot be seen.
      if (color[3] < 0.01 && !clippedBackground) continue;
      const clipped = place(key, element, rects, text);
      if (!clipped) continue;

      items.push({
        key,
        id,
        kind: "text",
        selector: describe(element),
        label: label(element, text),
        box: union(clipped),
        rects: clipped,
        color,
        ...textStyle(element, style),
        exempt: disabled(element),
        unmeasured:
          clippedBackground && color[3] < 0.01
            ? "The text is painted with its background (background-clip: text)."
            : null,
      });
    }

    // Values and placeholders of form controls, which the browser renders outside the DOM.
    const fields =
      "input:not([type=hidden],[type=checkbox],[type=radio],[type=image],[type=range],[type=color]," +
      "[type=file]),textarea,select";
    for (const root of roots()) {
      for (const element of root.querySelectorAll(fields)) {
        if (!eligible(element) || !visible(element)) continue;
        const style = getComputedStyle(element);
        let kind: "value" | "placeholder" = "value";
        let textPaint = style;
        let inner = 1;
        let text = "";
        if (element instanceof HTMLSelectElement) {
          text = element.selectedOptions[0]?.text ?? "";
        } else if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
          text = element.value;
          if (!text && element.placeholder) {
            kind = "placeholder";
            text = element.placeholder;
            textPaint = getComputedStyle(element, "::placeholder");
            inner = parseFloat(textPaint.opacity);
          }
        }
        if (!text.trim()) continue;
        const id = identity(element);
        const key = `${kind}:${id}`;
        // A value is never used as a label: it can be a password or personal data.
        const name = kind === "placeholder" ? text : undefined;
        const clipped = place(key, element, [contentBox(element, style)], name);
        if (!clipped) continue;
        items.push({
          key,
          id,
          kind,
          selector: describe(element),
          label: label(element, name),
          box: union(clipped),
          rects: clipped,
          color: rgba(textPaint.webkitTextFillColor),
          ...textStyle(element, textPaint, inner),
          exempt: disabled(element),
          unmeasured: null,
        });
      }
    }

    // Boundaries that identify a text field (WCAG 1.4.11).
    const boundaries =
      "input:not([type=hidden],[type=checkbox],[type=radio],[type=button],[type=submit]," +
      "[type=reset],[type=image],[type=range],[type=color],[type=file]),select,textarea," +
      "[role=textbox],[role=combobox],[role=searchbox],[role=spinbutton]";
    const seen = new Set<Element>();
    for (const root of roots()) {
      for (const element of root.querySelectorAll(boundaries)) {
        if (seen.has(element) || !eligible(element) || !visible(element)) continue;
        seen.add(element);
        const id = identity(element);
        const key = `boundary:${id}`;
        const box = toBox(element.getBoundingClientRect());
        if (!place(key, element, [box])) continue;
        const style = getComputedStyle(element);
        items.push({
          key,
          id,
          kind: "boundary",
          selector: describe(element),
          label: label(element),
          box,
          borders: sides(style),
          shadows: shadows(style.boxShadow),
          opacity: edgeOpacity(element),
          exempt: disabled(element),
        });
      }
    }

    // Icons that are the only visible content of a control.
    const actions = "button,a[href],[role=button],[role=link],[role=tab],[role=menuitem],summary";
    for (const root of roots()) {
      for (const element of root.querySelectorAll(actions)) {
        if (!eligible(element) || !visible(element) || hasVisibleText(element)) continue;
        const svg = element.querySelector("svg");
        if (!svg || !visible(svg)) continue;
        const box = toBox(svg.getBoundingClientRect());
        if (box.width < 6 || box.height < 6) continue;
        const id = identity(element);
        const key = `icon:${id}`;
        if (!place(key, element, [box])) continue;
        const paints = new Map<string, Rgba>();
        const approximate = new Set<string>();
        const { group } = layers(svg, approximate);
        let gradient = false;
        for (const shape of svg.querySelectorAll(
          "path,circle,rect,ellipse,line,polyline,polygon,text,use",
        )) {
          if (!visible(shape)) continue;
          const style = getComputedStyle(shape);
          // The shape's own opacity and that of every ancestor, such as a faded <g>, <svg>, or button.
          const { opacity } = layers(shape, approximate);
          for (const [paint, paintOpacity, width] of [
            [
              shape instanceof SVGLineElement ? "none" : style.fill,
              parseFloat(style.fillOpacity),
              1,
            ],
            [style.stroke, parseFloat(style.strokeOpacity), parseFloat(style.strokeWidth)],
          ] as const) {
            if (paint === "none" || !(width > 0)) continue;
            if (paint.startsWith("url(")) {
              gradient = true;
              continue;
            }
            const [r, g, b, a] = rgba(paint);
            const alpha = a * paintOpacity * opacity;
            // Keyed by the painted color, so the same color at another opacity is a separate paint.
            if (alpha > 0.01) paints.set(`${r},${g},${b},${alpha.toFixed(3)}`, [r, g, b, alpha]);
          }
        }
        icons.set(id, svg);
        items.push({
          key,
          id,
          kind: "icon",
          selector: describe(element),
          label: label(element),
          box,
          paints: [...paints.values()].sort((a, b) => b[3] - a[3]).slice(0, 4),
          group,
          gradient,
          approximate: [...approximate],
          exempt: disabled(element),
        });
      }
    }

    return { items, pending };
  }

  function grow(box: Box, by: number): Box {
    return { x: box.x - by, y: box.y - by, width: box.width + 2 * by, height: box.height + 2 * by };
  }

  function sample(requests: SampleRequest[]) {
    // The most distinct colors returned for one sampled area.
    const limit = 48;
    if (!image) throw new Error("No background has been captured");
    const { width, height, data } = image;
    const result: Record<string, Bin[]> = {};

    for (const { key, boxes, ring } of requests) {
      const counts = new Map<number, number>();
      for (const box of boxes) {
        const outer = ring === undefined ? box : grow(box, ring + 2);
        const inner = ring === undefined ? null : grow(box, ring);
        const x0 = Math.max(0, Math.floor(outer.x));
        const y0 = Math.max(0, Math.floor(outer.y));
        const x1 = Math.min(width, Math.ceil(outer.x + outer.width));
        const y1 = Math.min(height, Math.ceil(outer.y + outer.height));
        const area = (x1 - x0) * (y1 - y0);
        if (area <= 0) continue;
        const step = inner ? 1 : Math.max(1, Math.floor(Math.sqrt(area / 6000)));
        for (let y = y0; y < y1; y += step) {
          for (let x = x0; x < x1; x += step) {
            if (
              inner &&
              x >= inner.x &&
              x < inner.x + inner.width &&
              y >= inner.y &&
              y < inner.y + inner.height
            )
              continue;
            const index = (y * width + x) * 4;
            const color =
              ((data[index] ?? 0) << 16) | ((data[index + 1] ?? 0) << 8) | (data[index + 2] ?? 0);
            counts.set(color, (counts.get(color) ?? 0) + 1);
          }
        }
      }
      const bins: Bin[] = [...counts].map(([color, count]) => ({
        color: [(color >> 16) & 255, (color >> 8) & 255, color & 255],
        count,
      }));
      if (bins.length <= limit) {
        result[key] = bins;
        continue;
      }
      // Too many colors to send back, as in a gradient or a photo. Group them by
      // lightness into slices of equal pixel count, so the percentiles measured
      // later still cover the whole range. Each slice keeps its most common color
      // and the pixel count of the whole slice.
      const light = (bin: Bin) =>
        bin.color[0] * 0.2126 + bin.color[1] * 0.7152 + bin.color[2] * 0.0722;
      bins.sort((a, b) => light(a) - light(b));
      const total = bins.reduce((sum, bin) => sum + bin.count, 0);
      const slices: { color: Bin["color"]; count: number; top: number }[] = [];
      let seen = 0;
      for (const bin of bins) {
        const index = Math.min(limit - 1, Math.floor((seen / total) * limit));
        seen += bin.count;
        const slice = slices[index];
        if (!slice) {
          slices[index] = { color: bin.color, count: bin.count, top: bin.count };
          continue;
        }
        slice.count += bin.count;
        if (bin.count > slice.top) {
          slice.top = bin.count;
          slice.color = bin.color;
        }
      }
      result[key] = slices.filter(Boolean).map(({ color, count }) => ({ color, count }));
    }
    return result;
  }

  function deepActive() {
    let focused = document.activeElement;
    while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement;
    return focused;
  }

  function target(id: number) {
    const element = elements.get(id);
    if (!element) throw new Error(`Unknown element ${id}`);
    return element;
  }

  return {
    collect,
    sample,
    hasScope(selector: string) {
      return roots().some((root) => root.querySelector(selector) !== null);
    },

    freezeTransitions() {
      adopt(freeze, true);
    },
    setHidden(on: boolean, iconIds: number[]) {
      for (const root of roots()) {
        for (const element of root.querySelectorAll(`[${hideAttribute}]`))
          element.removeAttribute(hideAttribute);
      }
      if (on) for (const id of iconIds) icons.get(id)?.setAttribute(hideAttribute, "");
      adopt(hide, on);
    },

    async loadBackground(base64: string) {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const surface = new OffscreenCanvas(bitmap.width, bitmap.height);
      const draw = surface.getContext("2d")!;
      draw.drawImage(bitmap, 0, 0);
      image = draw.getImageData(0, 0, bitmap.width, bitmap.height);
    },

    async scrollToScreen(screen: number) {
      const before = scrollY;
      const step = Math.max(200, innerHeight - 64);
      scrollTo({ top: screen * step, behavior: "instant" });
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      return { moved: screen === 0 || scrollY > before + 1, y: scrollY };
    },

    register(element: Element, scope: string, ignore: string[]) {
      return {
        id: identity(element),
        label: label(element),
        inScope: inScope(element, scope, ignore),
      };
    },

    candidates(scope: string, ignore: string[], max: number): Candidate[] {
      const selector =
        "a[href],button,input:not([type=hidden]),select,textarea,summary," +
        '[tabindex]:not([tabindex="-1"]),[role=button],[role=link],[role=tab],[role=menuitem],' +
        "[role=checkbox],[role=switch],[role=option]";
      const groups = new Map<string, { element: Element; count: number }>();
      for (const root of roots()) {
        for (const element of root.querySelectorAll(selector)) {
          if (!inScope(element, scope, ignore) || !visible(element) || disabled(element)) continue;
          const style = getComputedStyle(element);
          const signature = [
            element.localName,
            element.getAttribute("class"),
            element.getAttribute("type"),
            element.getAttribute("role"),
            style.color,
            style.backgroundColor,
            style.borderTopColor,
            style.fontSize,
            style.fontWeight,
            style.outlineStyle,
          ].join("|");
          const group = groups.get(signature);
          if (group) group.count++;
          else groups.set(signature, { element, count: 1 });
        }
      }
      return [...groups.values()].slice(0, max).map(({ element, count }) => ({
        id: identity(element),
        selector: describe(element),
        label: label(element),
        represents: count,
      }));
    },

    chrome(id: number): Chrome {
      const element = target(id);
      const style = getComputedStyle(element);
      return {
        box: toBox(element.getBoundingClientRect()),
        opacity: edgeOpacity(element),
        outline: {
          style: style.outlineStyle,
          width: parseFloat(style.outlineWidth) || 0,
          offset: parseFloat(style.outlineOffset) || 0,
          color: rgba(style.outlineColor),
        },
        shadows: shadows(style.boxShadow),
        borders: sides(style),
        background: rgba(style.backgroundColor),
      };
    },

    reveal(id: number) {
      const element = target(id);
      element.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
      const box = toBox(element.getBoundingClientRect());
      const shown = clip(box);
      const root = element.getRootNode() as Document | ShadowRoot;
      const hit =
        shown && root.elementFromPoint(shown.x + shown.width / 2, shown.y + shown.height / 2);
      return {
        box,
        visible: Boolean(shown && visible(element)),
        hit: Boolean(hit && (hit === element || containsComposed(element, hit))),
      };
    },

    focus(id: number) {
      const element = target(id);
      if (element instanceof HTMLElement || element instanceof SVGElement)
        element.focus({ preventScroll: true });
      const active = deepActive();
      return {
        focused: Boolean(active && (active === element || containsComposed(element, active))),
        focusVisible: Boolean(active?.matches(":focus-visible")),
      };
    },
    inactive(id: number) {
      return disabled(target(id));
    },
    blur() {
      const active = deepActive();
      if (active instanceof HTMLElement || active instanceof SVGElement) active.blur();
    },
    expose(id: number | null) {
      Object.defineProperty(globalThis, "__nelcotaColorTarget", {
        value: id === null ? undefined : target(id),
        configurable: true,
      });
    },

    overlay(marks: { box: Box; label: string; right: boolean }[]) {
      const layer = document.createElement("div");
      layer.setAttribute(overlayAttribute, "");
      layer.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:none;";
      for (const { box, label, right } of marks) {
        const mark = document.createElement("div");
        mark.style.cssText =
          `position:fixed;left:${box.x - 3}px;top:${box.y - 3}px;width:${box.width + 2}px;` +
          `height:${box.height + 2}px;border:2px solid #e11d48;border-radius:3px;box-sizing:content-box;`;
        const badge = document.createElement("span");
        badge.textContent = label;
        badge.style.cssText =
          `position:absolute;${right ? "right" : "left"}:-2px;top:-18px;` +
          "background:#e11d48;color:#fff;" +
          "font:600 11px/16px system-ui,sans-serif;padding:0 4px;border-radius:3px;";
        mark.append(badge);
        layer.append(mark);
      }
      document.documentElement.append(layer);
    },
    clearOverlay() {
      for (const layer of document.querySelectorAll(`[${overlayAttribute}]`)) layer.remove();
    },
  };
}

export function createColorProbe(page: Page) {
  return page.evaluateHandle(installColorProbe);
}

export type ColorProbe = Awaited<ReturnType<typeof createColorProbe>>;
