import type { AlignmentLines, Direction } from "./alignment.mts";
import type { MeasuredGap } from "./spacing.mts";
import type { ReferenceMeasurement } from "./references.mts";
import type { Geometry } from "./geometry.mts";
import type { Measurement } from "./measurement.mts";

export type GuideTarget = {
  container: Element;
  bounds: DOMRect;
  direction: Direction;
  lines: AlignmentLines;
  gaps: MeasuredGap[] | undefined;
  references: ReferenceMeasurement[];
  deviations: Measurement[];
};

export function createGuideRenderer(geometry: Pick<Geometry, "query" | "composedParent">) {
  const root = document.documentElement;
  const layerSelector = "[data-nelcota-gridlines][data-gridline-layer]";
  root.querySelectorAll(":scope > " + layerSelector).forEach((layer) => layer.remove());

  const topLayerSelectors = [":modal", ":popover-open"]
    .filter((selector) => CSS.supports(`selector(${selector})`))
    .join(", ");
  // Content already in the top layer, such as a modal or an open menu.
  const topLayer = topLayerSelectors ? geometry.query(topLayerSelectors) : [];

  type Layer = { element: HTMLElement; left: number; top: number; scaleX: number; scaleY: number };
  // The page layer uses the key null. Each overlay in the top layer gets its own layer.
  const layers = new Map<Element | null, Layer | null>();

  function important(element: HTMLElement, styles: Record<string, string>): void {
    for (const [property, value] of Object.entries(styles)) {
      element.style.setProperty(property, value, "important");
    }
  }

  function hideBackdrops(): void {
    const marker = layerSelector + "::backdrop";
    const sheets = document.adoptedStyleSheets;
    if (
      sheets.some((sheet) => [...sheet.cssRules].some(({ cssText }) => cssText.startsWith(marker)))
    )
      return;

    const sheet = new CSSStyleSheet();
    sheet.replaceSync(
      `${marker} { display: none !important; background: none !important; backdrop-filter: none !important; }`,
    );
    document.adoptedStyleSheets = [...sheets, sheet];
  }

  function contains(ancestor: Element, element: Element | null): boolean {
    for (let node = element; node; node = geometry.composedParent(node)) {
      if (node === ancestor) return true;
    }
    return false;
  }

  // Hit-tests the overlap of two top-layer elements to see which one paints above.
  function paintsAbove(other: Element, host: Element): boolean {
    const a = other.getBoundingClientRect();
    const b = host.getBoundingClientRect();
    const left = Math.max(a.left, b.left);
    const right = Math.min(a.right, b.right);
    const top = Math.max(a.top, b.top);
    const bottom = Math.min(a.bottom, b.bottom);
    if (right <= left || bottom <= top) return false;

    // Check the nested element first, because its content is also inside the outer one.
    const order = contains(other, host) ? [host, other] : [other, host];
    for (const element of document.elementsFromPoint((left + right) / 2, (top + bottom) / 2)) {
      const owner = order.find((candidate) => contains(candidate, element));
      if (owner) return owner === other;
    }
    return false;
  }

  // Overlay guides skip the parts of the viewport covered by top-layer content above their overlay.
  function clipPath(host: Element): string {
    const covers = topLayer.filter((other) => other !== host && paintsAbove(other, host));
    if (!covers.length) return "none";

    const holes = covers.map((other) => {
      const { left, top, right, bottom } = other.getBoundingClientRect();
      return `M${left} ${top}H${right}V${bottom}H${left}Z`;
    });
    return `path(evenodd, "M-100000 -100000H100000V100000H-100000Z${holes.join("")}")`;
  }

  function createLayer(host: Element | null): Layer | null {
    if (!(root instanceof HTMLElement)) return null;

    const element = document.createElement("div");
    // Page guides stay below content already in the top layer. Overlay guides go above their overlay.
    const promote =
      typeof element.showPopover === "function" && (host !== null || !topLayer.length);
    element.dataset.gridlineLayer = host ? "overlay" : "page";
    element.dataset.nelcotaGridlines = "";
    element.setAttribute("aria-hidden", "true");
    if (promote) element.setAttribute("popover", "manual");

    // The page's own rules for [popover], :popover-open or div must not move, fade or hide the guides.
    important(element, {
      all: "initial",
      display: "block",
      position: "fixed",
      inset: "0",
      width: "auto",
      height: "auto",

      margin: "0",
      padding: "0",
      border: "0",
      background: "transparent",
      overflow: "visible",

      "pointer-events": "none",
      "z-index": "2147483647",

      transform: "none",
      translate: "none",
      scale: "none",
      rotate: "none",

      opacity: "1",
      filter: "none",
      transition: "none",
      animation: "none",
      visibility: "visible",
      "clip-path": host ? clipPath(host) : "none",
    });

    // Attaching to the root element leaves the children of body, dialogs and popovers unchanged.
    root.appendChild(element);
    if (promote) {
      hideBackdrops();
      element.showPopover();
    }

    // Outside the top layer, a transformed root element moves fixed descendants. Compensate for
    // its translation and scale.
    const rect = element.getBoundingClientRect();
    return {
      element,
      left: rect.left,
      top: rect.top,
      scaleX: element.offsetWidth ? rect.width / element.offsetWidth : 1,
      scaleY: element.offsetHeight ? rect.height / element.offsetHeight : 1,
    };
  }

  function layerFor(container: Element): Layer | null {
    let overlay: Element | null = container;
    while (overlay && (!topLayerSelectors || !overlay.matches(topLayerSelectors))) {
      overlay = geometry.composedParent(overlay);
    }

    if (!layers.has(overlay)) layers.set(overlay, createLayer(overlay));
    return layers.get(overlay) ?? null;
  }

  type Box = { x: number; y: number; width: number; height: number };

  function drawGuide(
    container: Element,
    { x, y, width, height }: Box,
    border: Record<string, string>,
  ): void {
    const layer = layerFor(container);

    if (!layer) return;

    const mark = document.createElement("div");
    mark.dataset.gridline = "";
    mark.setAttribute("aria-hidden", "true");
    important(mark, {
      all: "initial",
      display: "block",
      position: "absolute",
      "box-sizing": "content-box",
      "pointer-events": "none",

      left: `${(x - layer.left) / layer.scaleX}px`,
      top: `${(y - layer.top) / layer.scaleY}px`,
      width: `${width / layer.scaleX}px`,
      height: `${height / layer.scaleY}px`,
      ...border,
    });

    layer.element.appendChild(mark);
  }

  function drawSpacing(container: Element, measurements: MeasuredGap[]): void {
    for (const { gap, edge, nextStart, overlap } of measurements) {
      if (!gap.miss) continue;

      const { physicalAxis, px } = gap;
      const start = Math.min(edge, nextStart);
      const crossPosition = (overlap[0] + overlap[1]) / 2;
      const length = Math.max(2, Math.abs(px));

      if (physicalAxis === "y") {
        drawGuide(
          container,
          { x: crossPosition, y: start, width: 0, height: length },
          { "border-left": "2px dashed #d946ef" },
        );
        continue;
      }

      drawGuide(
        container,
        { x: start, y: crossPosition, width: length, height: 0 },
        { "border-top": "2px dashed #d946ef" },
      );
    }
  }

  function drawAlignment(
    container: Element,
    bounds: DOMRect,
    direction: Direction,
    lines: AlignmentLines,
  ): void {
    const rtl = direction === "rtl";
    const fromStart = (offset: number) => (rtl ? bounds.right - offset : bounds.left + offset);
    const fromEnd = (offset: number) => (rtl ? bounds.left + offset : bounds.right - offset);

    function verticalGuide(x: number, color: string): void {
      drawGuide(
        container,
        { x, y: bounds.top, width: 0, height: bounds.height },
        { "border-left": `1px dashed ${color}` },
      );
    }

    if (lines.lead !== undefined) verticalGuide(fromStart(lines.lead), "rgba(255,90,90,0.95)");
    if (lines.box !== undefined && lines.box !== lines.lead) {
      verticalGuide(fromStart(lines.box), "rgba(255,90,90,0.5)");
    }
    if (lines.iconCentre !== undefined) {
      verticalGuide(fromStart(lines.iconCentre), "rgba(255,90,90,0.35)");
    }
    if (lines.label !== undefined) verticalGuide(fromStart(lines.label), "rgba(255,90,90,0.95)");
    if (lines.trailing !== undefined) {
      verticalGuide(fromEnd(lines.trailing), "rgba(90,200,255,0.95)");
    }
    if (lines.trailCentre !== undefined) {
      verticalGuide(fromEnd(lines.trailCentre), "rgba(255,190,60,0.6)");
    }
  }

  function drawReference(
    container: Element,
    bounds: DOMRect,
    { axis, referencePoint }: ReferenceMeasurement,
  ): void {
    if (!referencePoint) return;
    const color = "#2dd4bf";
    if (axis === "x") {
      drawGuide(
        container,
        { x: referencePoint.x, y: bounds.top, width: 0, height: bounds.height },
        { "border-left": `2px dashed ${color}` },
      );
      return;
    }
    drawGuide(
      container,
      { x: bounds.left, y: referencePoint.y, width: bounds.width, height: 0 },
      { "border-top": `2px dashed ${color}` },
    );
  }

  function drawDeviation(
    container: Element,
    { physicalAxis, point, referencePoint }: Measurement,
  ): void {
    // Opposing ticks keep both positions visible even when the miss is just over 1 px.
    if (!referencePoint) return;
    const horizontal = physicalAxis === "x";
    const tick = ({ x, y }: Measurement["point"], offset: number, color: string) => {
      const box = horizontal
        ? { x, y: y + offset, width: 0, height: 8 }
        : { x: x + offset, y, width: 8, height: 0 };
      drawGuide(container, box, {
        [horizontal ? "border-left" : "border-top"]: `2px solid ${color}`,
      });
    };
    tick(referencePoint, -8, "#2dd4bf");
    tick(point, 0, "#e879f9");
  }

  return function renderGuides(targets: readonly GuideTarget[]): void {
    for (const { container, bounds, direction, lines, gaps, references, deviations } of targets) {
      if (gaps) drawSpacing(container, gaps);
      drawAlignment(container, bounds, direction, lines);
      for (const reference of references) drawReference(container, bounds, reference);
      for (const deviation of deviations) drawDeviation(container, deviation);
    }
  };
}
