import { isDeepStrictEqual } from "node:util";
import {
  contrast,
  dominant,
  hex,
  isLargeText,
  measure,
  over,
  requiredRatio,
  round,
} from "./color.mts";
import type { Bin, Rgb, Rgba } from "./color.mts";
import type {
  Box,
  BoundaryItem,
  Chrome,
  IconItem,
  Item,
  SampleRequest,
  TextItem,
} from "./probe.mts";
import type { ColorPlan, StateName } from "./plan.mts";

export type Status = "passed" | "failed" | "review" | "exempt" | "unmeasured";
export type Kind = "text" | "placeholder" | "value" | "boundary" | "icon" | "focus-indicator";

export type Check = {
  index: number;
  theme: string;
  context: "page" | StateName;
  kind: Kind;
  selector: string;
  label: string;

  status: Status;
  ratio: number | null;
  required: number;
  typical?: number;
  foreground?: string;
  background?: string;

  large?: boolean;
  fontSize?: number;
  fontWeight?: number;

  detail?: string;
  evidence?: string;
};

export type Draft = Omit<Check, "index" | "theme" | "context">;

/**
 * Paints a border, ring, or outline over the color that surrounds the element most, so the edge of a
 * neighboring element inside the sampled strip does not count as the adjacent color.
 */
function adjacent(color: Rgba, surrounding: Rgb, opacity: number) {
  const painted = over(color, surrounding, opacity);
  return { ratio: contrast(painted, surrounding), color: painted };
}

export function inset(box: Box, by: number): Box {
  const width = Math.max(1, box.width - 2 * by);
  const height = Math.max(1, box.height - 2 * by);
  return {
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
    width,
    height,
  };
}

export function borderWidth(sides: { width: number }[]) {
  return Math.max(0, ...sides.map(({ width }) => width));
}

function verdict(
  ratio: number,
  required: number,
  uniform: boolean,
  typical: number,
  approximate: string[],
): Status {
  if (ratio >= required) return "passed";
  if (!uniform && typical >= required) return "review";
  return approximate.length ? "review" : "failed";
}

function textCheck(item: TextItem, bins: Bin[] | undefined, plan: ColorPlan): Draft {
  const large = isLargeText(item.fontSize, item.fontWeight);
  const required = requiredRatio("text", large, plan.level);
  const base = {
    kind: item.kind,
    selector: item.selector,
    label: item.label,
    required,
    large,
    fontSize: item.fontSize,
    fontWeight: item.fontWeight,
  };
  if (item.unmeasured)
    return { ...base, status: "unmeasured", ratio: null, detail: item.unmeasured };
  const result = measure(item.color, bins, item.opacity, item.group);
  if (!result)
    return {
      ...base,
      status: "unmeasured",
      ratio: null,
      detail: "No background pixels were sampled.",
    };

  const notes: string[] = [];
  let status = verdict(result.worst, required, result.uniform, result.typical, item.approximate);
  if (!result.uniform)
    notes.push(`The background varies; the median pixel gives ${round(result.typical)}:1.`);
  if (item.approximate.length) notes.push(`Approximate because of ${item.approximate.join(", ")}.`);
  if (item.exempt) {
    status = "exempt";
    notes.push(item.exempt);
  }
  return {
    ...base,
    status,
    ratio: round(result.worst),
    typical: round(result.typical),
    foreground: hex(result.foreground),
    background: hex(result.background),
    ...(notes.length && { detail: notes.join(" ") }),
  };
}

function boundaryCheck(item: BoundaryItem, bins: Record<string, Bin[]>): Draft {
  const base = {
    kind: "boundary" as const,
    selector: item.selector,
    label: item.label,
    required: 3,
  };
  const outer = bins[`${item.key}:outer`];
  const outerColor = dominant(outer);
  if (!outerColor)
    return {
      ...base,
      status: "unmeasured",
      ratio: null,
      detail: "No adjacent pixels were sampled.",
    };

  const candidates: { name: string; ratio: number; color: Rgb }[] = [];
  for (const { side, width, style, color } of item.borders) {
    if (width < 0.5 || ["none", "hidden"].includes(style) || color[3] < 0.01) continue;
    const sampled = dominant(bins[`${item.key}:${side}`]);
    const painted = sampled ?? over(color, outerColor, item.opacity);
    candidates.push({
      name: `${side} border`,
      color: painted,
      ratio: contrast(painted, outerColor),
    });
  }
  for (const { color, spread, inset } of item.shadows) {
    if (inset || spread < 0.5 || color[3] < 0.01) continue;
    const result = adjacent(color, outerColor, item.opacity);
    candidates.push({ name: "box-shadow ring", ...result });
  }
  const fill = dominant(bins[`${item.key}:fill`]);
  if (fill) candidates.push({ name: "background", ratio: contrast(fill, outerColor), color: fill });

  const best = candidates.reduce<(typeof candidates)[number] | null>(
    (top, candidate) => (!top || candidate.ratio > top.ratio ? candidate : top),
    null,
  );
  if (!best)
    return {
      ...base,
      status: "unmeasured",
      ratio: null,
      detail: "No border, ring, or fill was found.",
    };
  const status: Status = item.exempt ? "exempt" : best.ratio >= 3 ? "passed" : "failed";
  return {
    ...base,
    status,
    ratio: round(best.ratio),
    foreground: hex(best.color),
    background: hex(outerColor),
    detail: `The strongest edge is the ${best.name}.${item.exempt ? ` ${item.exempt}` : ""}`,
  };
}

function iconCheck(item: IconItem, bins: Bin[] | undefined): Draft {
  const base = { kind: "icon" as const, selector: item.selector, label: item.label, required: 3 };
  const results = item.paints
    .map((paint) => measure(paint, bins, 1, item.group))
    .filter((result) => result !== null);
  const best = results.reduce<(typeof results)[number] | null>(
    (top, result) => (!top || result.worst > top.worst ? result : top),
    null,
  );
  if (!best) {
    return {
      ...base,
      status: "unmeasured",
      ratio: null,
      detail: item.gradient
        ? "The icon uses a gradient or pattern paint."
        : "The icon has no measurable paint.",
    };
  }
  const notes: string[] = [];
  let status: Status = best.worst >= 3 ? "passed" : item.approximate.length ? "review" : "failed";
  if (item.approximate.length) notes.push(`Approximate because of ${item.approximate.join(", ")}.`);
  if (item.exempt) {
    status = "exempt";
    notes.push(item.exempt);
  }
  return {
    ...base,
    status,
    ratio: round(best.worst),
    foreground: hex(best.foreground),
    background: hex(best.background),
    ...(notes.length && { detail: notes.join(" ") }),
  };
}

export function indicatorExtent(chrome: Chrome) {
  const outline =
    chrome.outline.style !== "none" && chrome.outline.width > 0
      ? Math.max(0, chrome.outline.offset + chrome.outline.width)
      : 0;
  const spread = Math.max(
    0,
    ...chrome.shadows.filter(({ inset }) => !inset).map(({ spread }) => spread),
  );
  return Math.ceil(Math.max(outline, spread)) + 1;
}

/**
 * A strip just inside an outline drawn within the element by a negative outline-offset, where it sits
 * on the element's own fill. Null when the outline reaches outside the border edge.
 */
export function insideOutline(chrome: Chrome): SampleRequest | null {
  const { style, width, offset } = chrome.outline;
  if (["none", "auto"].includes(style) || width <= 0 || offset + width > 0) return null;
  return { key: "focus:outline", boxes: [chrome.box], ring: offset - 2 };
}

export function focusCheck(
  target: Pick<Draft, "selector" | "label">,
  before: Chrome,
  after: Chrome,
  bins: Record<string, Bin[]>,
): Draft {
  const base = {
    kind: "focus-indicator" as const,
    selector: target.selector,
    label: target.label,
    required: 3,
  };
  const outer = bins["focus:ring"];
  const outerColor = dominant(outer);
  if (!outerColor)
    return {
      ...base,
      status: "unmeasured",
      ratio: null,
      detail: "No adjacent pixels were sampled.",
    };

  // A new layer can shift the indices of existing shadows without changing those rings.
  const outline = isDeepStrictEqual(before.outline, after.outline) ? null : after.outline;
  const rings = after.shadows.filter(
    (ring) => !before.shadows.some((old) => isDeepStrictEqual(old, ring)),
  );
  if (outline || rings.length) {
    if (outline?.style === "auto" && outline.width > 0) {
      return {
        ...base,
        status: "passed",
        ratio: null,
        detail: "The browser's default focus ring is shown.",
      };
    }
    const candidates: { name: string; ratio: number; color: Rgb; against: Rgb; where: string }[] =
      [];
    if (outline && outline.style !== "none" && outline.width > 0 && outline.color[3] > 0.01) {
      // An outline drawn inside the element sits on the element's own fill, not on the pixels around it.
      const inner = insideOutline(after) ? dominant(bins["focus:outline"]) : null;
      const against = inner ?? outerColor;
      candidates.push({
        name: `${outline.width}px outline`,
        ...adjacent(outline.color, against, after.opacity),
        against,
        where: inner ? "the element's fill inside it" : "the surrounding pixels",
      });
    }
    for (const { color, spread, inset } of rings) {
      if (inset || spread < 0.5 || color[3] < 0.01) continue;
      candidates.push({
        name: `${spread}px box-shadow ring`,
        ...adjacent(color, outerColor, after.opacity),
        against: outerColor,
        where: "the surrounding pixels",
      });
    }
    const best = candidates.reduce<(typeof candidates)[number] | null>(
      (top, candidate) => (!top || candidate.ratio > top.ratio ? candidate : top),
      null,
    );
    if (best) {
      return {
        ...base,
        status: best.ratio >= 3 ? "passed" : "failed",
        ratio: round(best.ratio),
        foreground: hex(best.color),
        background: hex(best.against),
        detail: `Measured the ${best.name} against ${best.where}.`,
      };
    }
  }

  // Without an outline or ring, the focused state must differ clearly from the unfocused one.
  const changes: { name: string; ratio: number; from: Rgb; to: Rgb }[] = [];
  const fillBefore = dominant(bins["focus:before"]);
  const fillAfter = dominant(bins["focus:after"]);
  if (fillBefore && fillAfter) {
    changes.push({
      name: "background",
      ratio: contrast(fillBefore, fillAfter),
      from: fillBefore,
      to: fillAfter,
    });
  }
  after.borders.forEach((side, index) => {
    const previous = before.borders[index];
    if (!previous || side.width < 0.5 || ["none", "hidden"].includes(side.style)) return;
    const from = over(previous.color, outerColor, before.opacity);
    const to = over(side.color, outerColor, after.opacity);
    changes.push({ name: `${side.side} border`, ratio: contrast(from, to), from, to });
  });
  const best = changes.reduce<(typeof changes)[number] | null>(
    (top, change) => (!top || change.ratio > top.ratio ? change : top),
    null,
  );
  const ratio = best?.ratio ?? 1;
  return {
    ...base,
    status: ratio >= 3 ? "passed" : "failed",
    ratio: round(ratio),
    ...(best && { foreground: hex(best.to), background: hex(best.from) }),
    detail:
      ratio >= 3
        ? `Focus changes the ${best?.name} by ${round(ratio)}:1.`
        : "Focus adds no outline or ring, and the control's colors change by less than 3:1.",
  };
}

// Sample the middle of each faded solid edge, away from rounded corners. This captures
// the actual background under a translucent border and Chromium's group compositing.
function fadedBorders(item: BoundaryItem): SampleRequest[] {
  const { x, y, width, height } = item.box;
  const requests: SampleRequest[] = [];
  for (const { side, width: thickness, style, color } of item.borders) {
    if (style !== "solid" || thickness < 1 || color[3] < 0.01 || color[3] * item.opacity >= 1)
      continue;
    const horizontal = side === "top" || side === "bottom";
    const edge = horizontal ? y : x;
    const end = side === "right" || side === "bottom";
    const center = end
      ? edge + (horizontal ? height : width) - thickness / 2
      : edge + thickness / 2;
    const strip = horizontal
      ? { x: x + width / 4, y: Math.floor(center), width: width / 2, height: 1 }
      : { x: Math.floor(center), y: y + height / 4, width: 1, height: height / 2 };
    requests.push({ key: `${item.key}:${side}`, boxes: [strip] });
  }
  return requests;
}

export function requestsFor(item: Item): SampleRequest[] {
  if (item.kind === "boundary") {
    const ring =
      Math.ceil(
        Math.max(0, ...item.shadows.filter(({ inset }) => !inset).map(({ spread }) => spread)),
      ) + 1;
    return [
      { key: `${item.key}:fill`, boxes: [inset(item.box, borderWidth(item.borders) + 1)] },
      { key: `${item.key}:outer`, boxes: [item.box], ring },
      ...fadedBorders(item),
    ];
  }
  if (item.kind === "icon") return [{ key: item.key, boxes: [item.box] }];
  return [{ key: item.key, boxes: item.rects }];
}

export function draftFor(item: Item, bins: Record<string, Bin[]>, plan: ColorPlan): Draft {
  if (item.kind === "boundary") return boundaryCheck(item, bins);
  if (item.kind === "icon") return iconCheck(item, bins[item.key]);
  return textCheck(item, bins[item.key], plan);
}
