import type { Geometry } from "./geometry.mts";
import { createLengths, styleHints } from "./lengths.mts";
import type { Length } from "./lengths.mts";
import type { Measurement } from "./measurement.mts";
import { rejectUnknownKeys } from "./plan.mts";
import type { GridlinesCoverage, GridlinesDiagnostic, GridlinesOptions } from "./probe.mts";
import type { createSpacing, MeasuredGap } from "./spacing.mts";

type Axis = "row" | "column";
type Side = "left" | "right" | "top" | "bottom";
type Sample = { key: string; value: number };
type Check = Omit<Measurement, "miss" | "location" | "key">;

export function gapMeasurement(
  element: Element,
  containerKey: string,
  entry: MeasuredGap,
): Measurement {
  const { gap, keys, ambiguous, edge, nextStart, overlap, hints } = entry;
  const cross = (overlap[0] + overlap[1]) / 2;
  const at = (n: number) => (gap.physicalAxis === "x" ? { x: n, y: cross } : { x: cross, y: n });
  const style = getComputedStyle(element);
  const property = gap.axis + "-gap";
  const value = style.getPropertyValue(property);
  const margins = hints.filter((hint) => / margin-(?:left|right|top|bottom): /.test(hint));
  const extra = margins.reduce(
    (sum, hint) => sum + parseFloat(hint.slice(hint.lastIndexOf(":") + 1)),
    0,
  );
  const explained =
    gap.miss &&
    margins.length &&
    value.endsWith("px") &&
    Math.abs(parseFloat(value) + extra - gap.px) <= 1 &&
    hints.length === margins.length;
  const name = element.id
    ? "#" + element.id
    : element.getAttribute("aria-label") || element.localName;
  return {
    key: JSON.stringify([containerKey, "spacing", gap.axis, keys]),
    location: [name, gap.from + " to " + gap.to, gap.axis + " gap"].join(" / "),
    measuredPx: gap.px,
    expectedPx: gap.expected,
    physicalAxis: gap.physicalAxis,
    miss: gap.miss,
    category: "spacing",
    confidence: "high",
    basis: "rule",
    point: at(nextStart),
    referencePoint: at(edge + gap.expected),
    ...(ambiguous && { ambiguous: true }),
    ...(explained && {
      cause: `The ${value} CSS gap plus ${Number(extra.toFixed(2))}px in adjacent margins accounts for the measured space.`,
    }),
    ...(gap.miss && {
      hints: [
        property + ": " + value,
        ...hints,
        ...(!hints.length && parseFloat(value) === gap.expected
          ? ["Check track stretch, distributed space and item sizing"]
          : []),
      ],
    }),
  };
}

// Require a strict majority and at least two supporting peers. A tied split has no reliable target.
export function majority(samples: Sample[], tolerance: number) {
  if (samples.length < 3) return;
  const sorted = samples.toSorted((a, b) => a.value - b.value);
  const median = sorted[Math.floor(sorted.length / 2)]!.value;
  const peers = sorted.filter(({ value }) => Math.abs(value - median) <= tolerance);
  if (peers.length <= samples.length / 2) return;
  const support = { matching: peers.length, total: samples.length };
  const confidence = peers.length >= 3 && peers.length / samples.length >= 0.75 ? "high" : "medium";
  return { expectedPx: median, support, confidence, basis: "peers", peers } as const;
}

export function measureLayout(
  options: GridlinesOptions,
  geometry: Geometry,
  spacing: ReturnType<typeof createSpacing>,
  requested: Map<Element, Set<Axis>>,
  tolerance: number,
) {
  const targets = new Map<Element, Measurement[]>();
  const diagnostics: GridlinesDiagnostic[] = [];
  const coverage: GridlinesCoverage[] = [];
  const lengths = createLengths();
  const sides = ["left", "right", "top", "bottom"] as const;
  const name = (el: Element) =>
    el === document.documentElement ? "Page" : el.id ? "#" + el.id : geometry.elementName(el);
  const key = (el: Element) => geometry.elementKey(el);
  const parentKey = (el: Element) => geometry.elementKey(el, geometry.elementName(el));
  const px = (el: Element, prop: string) =>
    parseFloat(getComputedStyle(el).getPropertyValue(prop)) || 0;
  const scoped =
    typeof options.auto === "string" ? new Set(geometry.query(options.auto)) : undefined;
  function inScope(element: Element) {
    if (!scoped) return true;
    for (let node: Element | null = element; node; node = geometry.composedParent(node)) {
      if (scoped.has(node)) return true;
    }
    return false;
  }
  function store(element: Element, check: Measurement) {
    const list = targets.get(element) ?? [];
    // Identical labels can occur on several different pairs in the same container.
    list.push(check);
    targets.set(element, list);
  }
  function add(el: Element, label: string, identity: unknown[], data: Check) {
    const miss = Math.abs(data.measuredPx - data.expectedPx) > tolerance;
    store(el, {
      ...data,
      miss,
      key: JSON.stringify(identity),
      location: name(el) + " / " + label,
      ...(miss && !data.hints && { hints: styleHints(el) }),
    });
  }
  function rules(input: unknown, source: string) {
    if (input === undefined) return [];
    if (!Array.isArray(input)) throw new TypeError(source + " must be an array");
    return input.map((rule: unknown) => {
      if (
        !rule ||
        typeof rule !== "object" ||
        !("selector" in rule) ||
        typeof rule.selector !== "string" ||
        !rule.selector.trim()
      )
        throw new TypeError(source + " needs a selector");
      const selector = rule.selector;
      return { selector, matches: geometry.query(selector), rule: rule as Record<string, unknown> };
    });
  }
  function record(
    source: GridlinesDiagnostic["source"],
    selector: string,
    matches: Element[],
    skipped: GridlinesCoverage["skipped"],
    edge?: string,
  ) {
    const measured = matches.length - skipped.length;
    coverage.push({
      source,
      selector,
      matched: matches.length,
      measured,
      skipped,
      ...(edge && { edge }),
    });
    if (!measured || skipped.some((s) => s.reason !== "clipped")) {
      const reasons = [...new Set(skipped.map((s) => s.reason))].join(", ");
      diagnostics.push({
        source,
        selector,
        reason: `measured ${measured}/${matches.length} ${edge ?? "targets"}${reasons ? " (" + reasons + ")" : ""} for`,
      });
    }
  }
  function inset(el: Element, side: Side, measuredPx: number, expectedPx: number, border = true) {
    const box = el.getBoundingClientRect();
    const x = side === "left" || side === "right";
    const sign = side === "left" || side === "top" ? 1 : -1;
    const origin = box[side] + sign * (border ? px(el, "border-" + side + "-width") : 0);
    const at = (d: number) =>
      x
        ? { x: origin + sign * d, y: box.top + box.height / 2 }
        : { x: box.left + box.width / 2, y: origin + sign * d };
    return {
      measuredPx,
      expectedPx,
      physicalAxis: x ? ("x" as const) : ("y" as const),
      point: at(measuredPx),
      referencePoint: at(expectedPx),
    };
  }

  type PaddingTarget = { expected: number; input: Length; ambiguous: boolean };
  const padding = new Map<Element, Map<Side, PaddingTarget | null>>();
  const paddingCoverage: { selector: string; matches: Element[]; side: Side; input: Length }[] = [];
  for (const { selector, matches, rule } of rules(options.padding, "padding")) {
    rejectUnknownKeys(rule, ["selector", ...sides], "padding rule");
    const fields = sides.filter((side) => side in rule);
    if (!fields.length) throw new TypeError("padding needs at least one physical side");
    const ambiguous = geometry.ambiguousKeys(matches.map(key));
    for (const side of fields) {
      const input = rule[side];
      if (!lengths.valid(input)) throw new TypeError("Invalid padding target for " + side);
      paddingCoverage.push({ selector, matches, side, input });
      for (const el of matches) {
        if (!geometry.visibleBounds(el)) continue;
        const expected = lengths.resolve(el, input);
        const targets = padding.get(el) ?? new Map<Side, PaddingTarget | null>();
        padding.set(el, targets);
        const prior = targets.get(side);
        if (expected === undefined || prior === null || (prior && prior.expected !== expected)) {
          targets.set(side, null);
        } else
          targets.set(side, {
            expected,
            input,
            ambiguous: !!prior?.ambiguous || ambiguous.has(key(el)),
          });
      }
    }
  }
  // Compute coverage after merging all rules so both sides of a conflict are marked skipped.
  for (const { selector, matches, side, input } of paddingCoverage) {
    const skipped = matches.flatMap((el) => {
      if (padding.get(el)?.get(side)) return [];
      const reason = !geometry.visibleBounds(el)
        ? geometry.skipReason(el)
        : lengths.resolve(el, input) === undefined
          ? "unresolved-token " + input
          : "conflicting-expectations";
      return [{ target: name(el), reason }];
    });
    record("PADDING", selector, matches, skipped, side);
  }
  for (const [el, fields] of padding) {
    for (const [side, target] of fields) {
      if (!target) continue;
      add(el, "padding-" + side, [key(el), "padding", side], {
        ...inset(el, side, px(el, "padding-" + side), target.expected),
        category: "padding",
        basis: "rule",
        confidence: "high",
        hints: [
          "padding-" + side + ": " + getComputedStyle(el).getPropertyValue("padding-" + side),
        ],
        ...(typeof target.input === "string" && { token: target.input }),
        ...(target.ambiguous && { ambiguous: true }),
      });
    }
  }

  function discoverGaps(el: Element) {
    const axes = (["row", "column"] as const).filter((axis) => !requested.get(el)?.has(axis));
    if (!axes.length) return;
    const style = getComputedStyle(el);
    const gaps = spacing
      .measure(el, Object.fromEntries(axes.map((axis) => [axis, 0])))
      .filter((entry) => {
        if (entry.distributed) return false;
        const rowMain = style.flexDirection.startsWith("row");
        const main = style.display.includes("flex")
          ? (entry.gap.axis === "column") === rowMain
          : entry.gap.axis === "column";
        return !(main ? style.justifyContent : style.alignContent).startsWith("space-");
      });
    for (const [axis, entries] of Map.groupBy(gaps, (entry) => entry.gap.axis)) {
      const declared = getComputedStyle(el).getPropertyValue(axis + "-gap");
      const css = declared.endsWith("px") ? parseFloat(declared) : undefined;
      const samples = entries.map(({ gap, keys }) => ({
        key: JSON.stringify(keys),
        value: gap.px,
      }));
      const pattern = majority(
        samples.filter(({ value }) => value >= 0),
        tolerance,
      );
      const expected = pattern?.expectedPx ?? css;
      if (expected === undefined) continue;
      for (const entry of entries) {
        const { gap } = entry;
        if (gap.px < -tolerance) continue; // Report intersecting boxes once as overlap.
        const check = gapMeasurement(el, parentKey(el), {
          ...entry,
          gap: { ...gap, expected, miss: Math.abs(gap.px - expected) > tolerance },
        });
        check.key = JSON.stringify([parentKey(el), "auto-gap", axis, entry.keys]);
        check.basis = pattern ? "peers" : "css";
        check.confidence = pattern?.confidence ?? "low";
        if (pattern) {
          check.support = pattern.support;
          check.referenceKeys = pattern.peers
            .map((p) => p.key)
            .filter((id) => id !== JSON.stringify(entry.keys))
            .sort();
        }
        store(el, check);
      }
    }
  }

  const explicitPeers = new Set<Element>();
  function signature(el: Element) {
    const label = el.getAttribute("data-slot") || el.getAttribute("role") || el.classList[0];
    if (label) return el.localName + "." + label;
    // Unnamed wrappers can serve entirely different purposes even when they share a tag.
    const structure = [...el.children].map((child) => child.localName).join(",");
    return structure ? el.localName + "(" + structure + ")" : el.localName;
  }
  function peers(members: Element[], selector: string, part?: string) {
    const keys = members.map(key);
    const duplicates = geometry.ambiguousKeys(keys);
    function compare(label: string, side: Side, parts: Element[], isPadding: boolean) {
      const samples = members.map((el, i) => ({
        key: keys[i]!,
        value: isPadding
          ? px(el, "padding-" + side)
          : parts[i]!.getBoundingClientRect()[side] - el.getBoundingClientRect()[side],
      }));
      const pattern = majority(samples, tolerance);
      if (!pattern) return;
      members.forEach((el, i) => {
        if (isPadding && padding.get(el)?.has(side)) return;
        const sample = samples[i]!;
        const miss = Math.abs(sample.value - pattern.expectedPx) > tolerance;
        add(el, selector + " / " + label, [sample.key, "component", selector, label], {
          ...inset(el, side, sample.value, pattern.expectedPx, isPadding),
          category: "component",
          basis: "peers",
          support: pattern.support,
          confidence: pattern.confidence,
          referenceKeys: pattern.peers
            .filter((p) => p.key !== sample.key)
            .map((p) => p.key)
            .sort(),
          ...(duplicates.size && { ambiguous: true }),
          ...(miss && { hints: [...styleHints(el), ...(isPadding ? [] : styleHints(parts[i]!))] }),
        });
      });
    }
    for (const side of sides) compare("padding-" + side, side, members, true);
    const children = members.map((el) =>
      part
        ? [...el.querySelectorAll(part)]
        : [...geometry.flowChildren(el)].filter((child) => geometry.inFlowBounds(child)),
    );
    for (const [index, child] of (children[0] ?? []).entries()) {
      const parts = children.map((list) => list[index]);
      if (
        !parts.every(
          (item): item is Element =>
            !!item && (part !== undefined || signature(item) === signature(child)),
        )
      )
        continue;
      const label = part ?? signature(child) + "[" + (index + 1) + "]";
      compare(label + " left", "left", parts, false);
      compare(label + " top", "top", parts, false);
    }
  }
  for (const { selector, matches, rule } of rules(options.repeat, "repeat")) {
    rejectUnknownKeys(rule, ["selector", "part"], "repeat rule");
    const part = rule.part;
    if (part !== undefined && (typeof part !== "string" || !part.trim()))
      throw new TypeError("repeat needs a part selector");
    if (part) document.querySelector(part);
    const skipped: GridlinesCoverage["skipped"] = [];
    const visible = matches.filter((el) => {
      if (!geometry.visibleBounds(el)) {
        skipped.push({ target: name(el), reason: geometry.skipReason(el) });
        return false;
      }
      if (part) {
        const items = el.querySelectorAll(part);
        if (items.length !== 1 || !geometry.visibleBounds(items[0]!)) {
          skipped.push({ target: name(el), reason: "part-must-match-one-visible-element" });
          return false;
        }
      }
      return true;
    });
    if (visible.length >= 3) {
      visible.forEach((el) => explicitPeers.add(el));
      peers(visible, selector, part);
      for (const el of visible) {
        if (!targets.get(el)?.some((m) => m.category === "component"))
          skipped.push({ target: name(el), reason: "no-majority" });
      }
    } else for (const el of visible) skipped.push({ target: name(el), reason: "need-three-peers" });
    record("REPEAT", selector, matches, skipped);
  }

  function inspectBox(el: Element, box: DOMRect) {
    const style = getComputedStyle(el);
    const root = el === document.documentElement;
    const id = root ? "document" : parentKey(el);
    for (const horizontal of [true, false]) {
      const overflow = horizontal ? style.overflowX : style.overflowY;
      const clipped = overflow === "hidden" || overflow === "clip";
      if (!clipped && !(horizontal && (root || scoped?.has(el)))) continue;
      if (scoped?.has(el) && !root && ["auto", "scroll"].includes(overflow)) continue;
      const delta = horizontal
        ? el.scrollWidth - el.clientWidth
        : el.scrollHeight - el.clientHeight;
      const x = root
        ? document.documentElement.clientWidth
        : box.right - px(el, "border-right-width");
      const y = box.bottom - px(el, "border-bottom-width");
      const point = horizontal
        ? { x, y: root ? innerHeight / 2 : box.top + box.height / 2 }
        : { x: box.left + box.width / 2, y };
      const category = clipped ? "clipping" : "overflow";
      const axis = horizontal ? "x" : "y";
      add(el, category + " " + axis, [id, category, axis], {
        category,
        physicalAxis: axis,
        basis: "geometry",
        confidence: clipped ? "low" : "high",
        measuredPx: delta,
        expectedPx: 0,
        referencePoint: point,
        point: { x: point.x + (horizontal ? delta : 0), y: point.y + (horizontal ? 0 : delta) },
      });
    }
    if (
      el instanceof SVGSVGElement &&
      (options.optical ?? true) &&
      box.width <= 64 &&
      box.height <= 64
    ) {
      const ink = geometry.inkBounds(el);
      for (const side of ["left", "top"] as const) {
        const size = side === "left" ? "width" : "height";
        const axis = side === "left" ? "x" : "y";
        const mid = box[size] / 2;
        const shift = ink[side] + ink[size] / 2 - box[side] - mid;
        add(el, "SVG ink center " + axis, [key(el), "ink", axis], {
          ...inset(el, side, mid + shift, mid, false),
          measuredPx: shift,
          expectedPx: 0,
          category: "optical",
          basis: "ink",
          confidence: "low",
        });
      }
    }
    if (!(el instanceof HTMLElement) || !el.childNodes.length || style.display === "inline") return;
    for (const [side, other] of [
      ["right", "left"],
      ["bottom", "top"],
    ] as const) {
      if (padding.get(el)?.has(side) || padding.get(el)?.has(other)) continue;
      const value = px(el, "padding-" + side);
      const target = px(el, "padding-" + other);
      if (!value && !target) continue;
      add(el, "padding-" + side + " vs " + other, [key(el), "symmetry", side], {
        ...inset(el, side, value, target),
        category: "padding",
        basis: "symmetry",
        confidence: "low",
      });
    }
  }

  function inspectChildren(el: Element) {
    const children = [...geometry.flowChildren(el)].flatMap((child) => {
      const bounds = geometry.inFlowBounds(child);
      return bounds ? [{ child, bounds }] : [];
    });
    if (children.length < 2) return;
    const style = getComputedStyle(el);
    const layout = /grid|flex/.test(style.display);
    if (layout || children.length >= 4) discoverGaps(el);
    const groups = Map.groupBy(
      children.map(({ child }) => child).filter((child) => !explicitPeers.has(child)),
      signature,
    );
    for (const [label, group] of groups) {
      if (group.length >= 3 && group[0]?.children.length) peers(group, name(el) + " / " + label);
    }
    const ambiguous = geometry.ambiguousKeys(children.map(({ child }) => key(child)));
    const containerKey = parentKey(el);
    type Child = (typeof children)[number];
    function overlap(a: Child, b: Child, adjacent: boolean) {
      const x = Math.max(a.bounds.left, b.bounds.left);
      const y = Math.max(a.bounds.top, b.bounds.top);
      const w = Math.min(a.bounds.right, b.bounds.right) - x;
      const h = Math.min(a.bounds.bottom, b.bounds.bottom) - y;
      const depth = Math.max(0, Math.min(w, h));
      if (depth <= tolerance && !adjacent) return;
      const horizontal = w <= h;
      const ids = [key(a.child), key(b.child)].sort();
      add(el, name(a.child) + " × " + name(b.child) + " overlap", [containerKey, "overlap", ids], {
        category: "overlap",
        confidence: "medium",
        basis: "geometry",
        measuredPx: depth,
        expectedPx: 0,
        ...(depth > tolerance && { physicalAxis: horizontal ? ("x" as const) : ("y" as const) }),
        point: horizontal ? { x: x + w, y: y + h / 2 } : { x: x + w / 2, y: y + h },
        referencePoint: horizontal ? { x, y: y + h / 2 } : { x: x + w / 2, y },
        ...(depth > tolerance && { hints: [...styleHints(a.child), ...styleHints(b.child)] }),
        ...(ids.some((id) => ambiguous.has(id)) && { ambiguous: true }),
      });
    }
    // Adjacency follows DOM order so moving a child a few pixels cannot drop a passing check.
    for (let i = 1; i < children.length; i++) overlap(children[i - 1]!, children[i]!, true);
    const vertical = el.scrollHeight > el.scrollWidth;
    const start = vertical ? "top" : "left";
    const end = vertical ? "bottom" : "right";
    const ordered = children
      .map((item, index) => ({ ...item, index }))
      .sort((a, b) => a.bounds[start] - b.bounds[start]);
    for (const [i, a] of ordered.entries()) {
      for (let j = i + 1; j < ordered.length; j++) {
        const b = ordered[j]!;
        if (b.bounds[start] >= a.bounds[end] - tolerance) break;
        if (Math.abs(a.index - b.index) > 1) overlap(a, b, false);
      }
    }
  }
  if (options.auto) {
    const elements = geometry.query("*").filter(inScope);
    let measured = 0;
    for (const el of elements) {
      if (!(el instanceof HTMLElement || el instanceof SVGSVGElement)) continue;
      const bounds = geometry.visibleBounds(el);
      if (!bounds) continue;
      measured++;
      inspectBox(el, bounds);
      if (el.childElementCount || el.shadowRoot || el instanceof HTMLSlotElement)
        inspectChildren(el);
    }
    const selector = typeof options.auto === "string" ? options.auto : "*";
    coverage.push({
      source: "AUTO",
      selector,
      matched: elements.length,
      measured,
      skipped: [],
      discovery: "automatic",
    });
    if (!measured)
      diagnostics.push({ source: "AUTO", selector, reason: "no rendered elements for" });
  }
  return { targets, coverage, diagnostics, inScope };
}
