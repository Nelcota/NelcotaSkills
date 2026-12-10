import type { AlignmentLines, Direction } from "./alignment.mts";
import type { MeasuredGap } from "./spacing.mts";
import type { ReferenceMeasurement } from "./references.mts";
import type { Geometry } from "./geometry.mts";

export type GuideTarget = {
  container: Element;
  bounds: DOMRect;
  direction: Direction;
  lines: AlignmentLines;
  gaps: MeasuredGap[] | undefined;
  references: ReferenceMeasurement[];
};

export function createGuideRenderer(geometry: Pick<Geometry, "query" | "composedParent">) {
  geometry.query("[data-gridline], [data-gridline-layer]")
    .forEach((guide) => guide.remove());

  const topLayerSelectors = [":modal", ":popover-open"]
    .filter((selector) => CSS.supports(`selector(${selector})`))
    .join(", ");
  const guideLayers = new Map<HTMLElement, HTMLDivElement>();
  // Page guides stay below an open modal and its backdrop.
  const modalOpen = topLayerSelectors.includes(":modal") && geometry.query(":modal").length > 0;

  function createSurface(overlay: HTMLElement): HTMLDivElement {
    // A fixed top-layer popover uses viewport coordinates even inside a transformed modal or body.
    const surface = document.createElement("div");
    surface.dataset.gridlineLayer = "";
    surface.setAttribute("popover", "manual");
    surface.setAttribute("aria-hidden", "true");
    Object.assign(surface.style, {
      position: "fixed",
      inset: "0",
      width: "auto",
      height: "auto",
      margin: "0",
      padding: "0",
      border: "0",
      background: "transparent",
      overflow: "visible",
      pointerEvents: "none",
    });

    overlay.appendChild(surface);
    guideLayers.set(overlay, surface);

    return surface;
  }

  function guideLayer(container: Element): HTMLElement | null {
    let overlay: Element | null = container;
    while (overlay && (!topLayerSelectors || !overlay.matches(topLayerSelectors))) {
      overlay = geometry.composedParent(overlay);
    }

    const page = !(overlay instanceof HTMLElement);
    const host = overlay instanceof HTMLElement ? overlay : document.body ?? document.documentElement;
    if (!(host instanceof HTMLElement)) return null;
    if (typeof host.showPopover !== "function" || (page && modalOpen)) return host;

    return guideLayers.get(host) ?? createSurface(host);
  }

  function drawGuide(container: Element, style: Partial<CSSStyleDeclaration>): void {
    const layer = guideLayer(container);

    if (!layer) return;

    const mark = document.createElement("div");
    mark.dataset.gridline = "";
    mark.setAttribute("aria-hidden", "true");
    Object.assign(mark.style, {
      position: "fixed",
      zIndex: 2147483646,
      pointerEvents: "none",
      ...style,
    });

    layer.appendChild(mark);
  }

  function drawSpacing(container: Element, measurements: MeasuredGap[]): void {
    for (const { gap, edge, nextStart, overlap } of measurements) {
      if (!gap.miss) continue;

      const { physicalAxis, px } = gap;
      const start = Math.min(edge, nextStart);
      const crossPosition = (overlap[0] + overlap[1]) / 2;
      const length = Math.max(2, Math.abs(px));

      if (physicalAxis === "y") {
        drawGuide(container, {
          top: `${start}px`,
          left: `${crossPosition}px`,
          height: `${length}px`,
          borderLeft: "2px dashed #d946ef",
        });
        continue;
      }

      drawGuide(container, {
        left: `${start}px`,
        top: `${crossPosition}px`,
        width: `${length}px`,
        borderTop: "2px dashed #d946ef",
      });
    }
  }

  function drawAlignment(container: Element, bounds: DOMRect, direction: Direction, lines: AlignmentLines): void {
    const rtl = direction === "rtl";
    const fromStart = (offset: number) => rtl ? bounds.right - offset : bounds.left + offset;
    const fromEnd = (offset: number) => rtl ? bounds.left + offset : bounds.right - offset;

    function verticalGuide(x: number, color: string): void {
      drawGuide(container, {
        left: `${x}px`,
        top: `${bounds.top}px`,
        height: `${bounds.height}px`,
        width: "0",
        borderLeft: `1px dashed ${color}`,
      });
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

  function drawReference(container: Element, bounds: DOMRect, { axis, referencePoint }: ReferenceMeasurement): void {
    if (!referencePoint) return;
    const color = "#2dd4bf";
    drawGuide(container, axis === "x" ? {
      left: `${referencePoint.x}px`,
      top: `${bounds.top}px`,
      height: `${bounds.height}px`,
      borderLeft: `2px dashed ${color}`,
    } : {
      left: `${bounds.left}px`,
      top: `${referencePoint.y}px`,
      width: `${bounds.width}px`,
      borderTop: `2px dashed ${color}`,
    });
  }

  return function renderGuides(targets: readonly GuideTarget[]): void {
    for (const { container, bounds, direction, lines, gaps, references } of targets) {
      if (gaps) drawSpacing(container, gaps);
      drawAlignment(container, bounds, direction, lines);
      for (const reference of references) drawReference(container, bounds, reference);
    }

    for (const layer of guideLayers.values()) {
      layer.showPopover();
    }
  };
}
