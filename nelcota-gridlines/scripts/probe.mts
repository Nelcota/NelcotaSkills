import { createLengths, styleHints } from "./lengths.mts";
import { gapMeasurement, majority, measureLayout } from "./layout.mts";
import { liveGridlines } from "./live.mts";
import { createAlignment } from "./alignment.mts";
import type { Alignment } from "./alignment.mts";
import { createGeometry } from "./geometry.mts";
import type { Geometry } from "./geometry.mts";
import { createGuideRenderer } from "./guides.mts";
import type { GuideTarget } from "./guides.mts";
import { rejectUnknownKeys } from "./plan.mts";
import { measureReferences } from "./references.mts";
import type { Measurement } from "./measurement.mts";
import { createSpacing } from "./spacing.mts";
import type { SpacingReport } from "./spacing.mts";

export interface GridlinesOptions {
  draw?: boolean;
  auto?: boolean | string | undefined;
  optical?: boolean | undefined;
  padding?: unknown;
  repeat?: unknown;
  containers?: string | undefined;
  spacing?: unknown;
  alignment?: unknown;
}

export type GridlinesReport = Alignment & {
  container: string;
  x: number;
  w: number;
  spacing?: SpacingReport;
  measurements: Measurement[];
};

export type GridlinesDiagnostic = {
  source: "CONTAINERS" | "SPACING" | "ALIGNMENT" | "PADDING" | "REPEAT" | "AUTO";
  selector: string;
  reason?: string;
};

export type GridlinesAudit = {
  reports: GridlinesReport[];
  diagnostics: GridlinesDiagnostic[];
  coverage: GridlinesCoverage[];
};

export type GridlinesCoverage = {
  source: GridlinesDiagnostic["source"];
  selector: string;

  reference?: string;
  edge?: string;
  axis?: "row" | "column";
  expectedPx?: number;
  token?: string;
  discovery?: "automatic";

  matched: number;
  measured: number;
  skipped: { target: string; reason: string }[];
};

declare global {
  interface Window {
    __gridlines: typeof gridlines;
    __gridlinesLive: typeof liveGridlines;
    __gridlinesStop?: () => void;
    __gridlinesAudit: typeof inspectGridlines;
  }
}

function defaultContainers(): string {
  return [
    "aside",
    "nav",
    "header",
    "section",
    "article",
    "dialog",
    '[role="dialog"]',
    '[role="menu"]',
    '[role="listbox"]',
    '[role="toolbar"]',
    '[data-slot="dialog-content"]',
    '[data-slot="sheet-content"]',
    '[data-slot="popover-content"]',
    '[data-slot="dropdown-menu-content"]',
    '[data-slot="card"]',
  ].join(", ");
}

export function formatDiagnostic({
  source,
  selector,
  reason = "selector matched no containers",
}: GridlinesDiagnostic): string {
  return `[gridlines] ${source} ${reason}: ${selector}`;
}

function validateOptions(options: GridlinesOptions): void {
  if (options === null || typeof options !== "object" || Array.isArray(options)) {
    throw new TypeError("Gridlines options must be an object.");
  }

  rejectUnknownKeys(
    options,
    ["draw", "containers", "spacing", "alignment", "auto", "optical", "padding", "repeat"],
    "Gridlines options",
  );
  if (
    options.auto !== undefined &&
    typeof options.auto !== "boolean" &&
    (typeof options.auto !== "string" || !options.auto.trim())
  )
    throw new TypeError("auto needs a boolean or selector");
  if (options.optical !== undefined && typeof options.optical !== "boolean")
    throw new TypeError("optical must be a boolean");
  if (options.draw !== undefined && typeof options.draw !== "boolean") {
    throw new TypeError("Gridlines draw option must be a boolean.");
  }

  if (options.containers !== undefined && typeof options.containers !== "string") {
    throw new TypeError("Gridlines containers option must be a selector string.");
  }
}

function measureGridlines(options: GridlinesOptions, geometry: Geometry) {
  const tolerance = 1;
  const spacing = createSpacing(geometry, tolerance);
  const measureAlignment = createAlignment(tolerance);

  const {
    targets: spacingTargets,
    plan: spacingPlan,
    conflicts,
    tokens,
    unresolved,
    requested,
    diagnostics: spacingDiagnostics,
  } = spacing.readTargets(options.spacing);
  const {
    targets: referenceTargets,
    diagnostics: referenceDiagnostics,
    coverage,
  } = measureReferences(options.alignment, geometry, tolerance);
  const layout = measureLayout(options, geometry, spacing, requested, tolerance);
  coverage.push(...layout.coverage);
  const explicitOnly =
    !options.containers &&
    !options.auto &&
    (spacingPlan.length > 0 ||
      layout.coverage.length > 0 ||
      (Array.isArray(options.alignment) && options.alignment.length > 0));
  const containerSelector = options.containers || defaultContainers();
  const candidates = explicitOnly ? [] : geometry.query(containerSelector).filter(layout.inScope);
  const belowDiscoverySize = new Set<Element>();
  const containers = candidates.filter((container) => {
    if (options.containers || container.matches("dialog[open]")) return true;
    const bounds = geometry.visibleBounds(container);
    if (!bounds) return false;
    if (bounds.width > 120 && bounds.height > 24) return true;
    belowDiscoverySize.add(container);
    return false;
  });
  const inferredContainers = new Set(containers);
  const layoutContainers = new Set([...containers, ...spacingTargets.keys()]);
  const identity = (element: Element) =>
    geometry.elementKey(element, geometry.elementName(element));
  const matchedContainers = new Set([
    ...candidates,
    ...spacingPlan.flatMap(({ matches }) => matches),
  ]);
  const ambiguousContainers = geometry.ambiguousKeys([...matchedContainers].map(identity));
  const diagnostics: GridlinesDiagnostic[] = [
    ...spacingDiagnostics.map(({ selector, reason }) => ({
      source: "SPACING" as const,
      selector,
      reason,
    })),
    ...referenceDiagnostics,
    ...layout.diagnostics,
  ];

  const reports: GridlinesReport[] = [];
  const guideTargets: GuideTarget[] = [];
  const inferredMeasured = new Set<Element>();
  const spacingMeasured = new Map<Element, Set<"row" | "column">>();
  const name = (element: Element) =>
    element.id ? "#" + element.id : geometry.elementName(element);

  for (const container of new Set([
    ...layoutContainers,
    ...referenceTargets.keys(),
    ...layout.targets.keys(),
  ])) {
    const bounds = geometry.visibleBounds(container);
    if (!bounds) continue;

    const containerName = geometry.elementName(container);
    const containerKey = identity(container);
    const context = { key: containerKey, name: container.id ? "#" + container.id : containerName };
    const items = inferredContainers.has(container)
      ? geometry.readItems(container, bounds, options.optical ?? !!options.auto)
      : [];
    const flexLines = inferredContainers.has(container) ? geometry.flexRows(container, items) : [];
    const { direction, writingMode } = getComputedStyle(container);
    const horizontal = writingMode === "horizontal-tb";
    const { measurements, opposite, ...alignment } = measureAlignment(
      items,
      bounds,
      flexLines,
      context,
      geometry.ambiguousKeys(items.map(({ key }) => key)),
      direction === "rtl" && horizontal ? "rtl" : "ltr",
    );
    if (measurements.length) inferredMeasured.add(container);
    // Leading and trailing guides follow the container, so a row in the other direction needs its own container.
    if (horizontal && opposite.length) {
      diagnostics.push({
        source: "CONTAINERS",
        selector: context.name,
        reason: `${opposite.length} rows run opposite to the container direction (${opposite
          .map(({ y, item }) => `y${y} ${item}`)
          .join(", ")}) in`,
      });
    }
    const expected = spacingTargets.get(container);
    const gaps = expected && spacing.measure(container, expected);
    if (expected && gaps) {
      const measuredAxes = new Set(gaps.map(({ gap }) => gap.axis));
      spacingMeasured.set(container, measuredAxes);
      for (const axis of ["row", "column"] as const) {
        if (expected[axis] !== undefined && !measuredAxes.has(axis)) {
          diagnostics.push({
            source: "SPACING",
            selector: context.name,
            reason: "no measurable " + axis + " pairs in",
          });
        }
      }
    }
    const explicit = referenceTargets.get(container) ?? [];
    const extra = layout.targets.get(container) ?? [];
    for (const entry of gaps ?? []) {
      const check = gapMeasurement(container, containerKey, entry);
      const token = tokens.get(container)?.[entry.gap.axis];
      if (token) check.token = token;
      measurements.push(check);
    }

    reports.push({
      container: containerName,
      x: Math.round(bounds.left),
      w: Math.round(bounds.width),
      ...alignment,
      measurements: [
        ...measurements.map<Measurement>((check) =>
          ambiguousContainers.has(containerKey) ? { ...check, ambiguous: true } : check,
        ),
        ...explicit,
        ...extra,
      ],
      ...(expected && gaps && { spacing: { expected, gaps: gaps.map(({ gap }) => gap) } }),
    });

    if (options.draw !== false) {
      guideTargets.push({
        container,
        bounds,
        direction: alignment.direction,
        lines: alignment.lines,
        gaps,
        references: explicit,
        deviations: [...measurements, ...explicit, ...extra].filter((check) => check.miss),
      });
    }
  }

  if (!explicitOnly) {
    const skipped = candidates.flatMap((element) =>
      inferredMeasured.has(element) && !belowDiscoverySize.has(element)
        ? []
        : [
            {
              target: name(element),
              reason: belowDiscoverySize.has(element)
                ? "below-discovery-size"
                : geometry.visibleBounds(element)
                  ? "no-alignment-measurements"
                  : geometry.skipReason(element),
            },
          ],
    );
    const measured = candidates.length - skipped.length;
    coverage.unshift({
      source: "CONTAINERS",
      selector: containerSelector,
      matched: candidates.length,
      measured,
      skipped,
      ...(!options.containers && { discovery: "automatic" }),
    });
    // Containers clipped away by a scroller that renders, as in a carousel, are reported but not a partial measurement.
    if (options.containers && (!measured || skipped.some(({ reason }) => reason !== "clipped"))) {
      diagnostics.push({
        source: "CONTAINERS",
        selector: options.containers,
        ...(candidates.length && {
          reason: `measured ${measured}/${candidates.length} matched containers for`,
        }),
      });
    }
  }

  for (const { selector, expected, matches } of spacingPlan) {
    if (!matches.length) diagnostics.push({ source: "SPACING", selector });
    else {
      const visible = matches.filter((element) => geometry.visibleBounds(element)).length;
      const clipped = matches.filter(
        (element) => !geometry.visibleBounds(element) && geometry.skipReason(element) === "clipped",
      ).length;
      if (!visible || visible + clipped < matches.length) {
        diagnostics.push({
          source: "SPACING",
          selector,
          reason: visible
            ? `found ${visible}/${matches.length} visible containers for`
            : "selector matched no visible containers",
        });
      }
    }
    for (const axis of ["row", "column"] as const) {
      if (expected[axis] === undefined) continue;
      const skipped = matches.flatMap((element) =>
        spacingMeasured.get(element)?.has(axis)
          ? []
          : [
              {
                target: name(element),
                reason: unresolved.get(element)?.has(axis)
                  ? "unresolved-token"
                  : conflicts.get(element)?.has(axis)
                    ? "conflicting-expectations"
                    : geometry.visibleBounds(element)
                      ? "no-measurable-pairs"
                      : geometry.skipReason(element),
              },
            ],
      );
      const input = expected[axis];
      coverage.push({
        source: "SPACING",
        selector,
        axis,
        ...(typeof input === "string" ? { token: input } : { expectedPx: input }),
        matched: matches.length,
        measured: matches.length - skipped.length,
        skipped,
      });
    }
  }

  return { audit: { reports, diagnostics, coverage }, guideTargets };
}

function inspectGridlines(options: GridlinesOptions = {}): GridlinesAudit {
  validateOptions(options);
  const geometry = createGeometry();
  // Clear the previous overlay before taking any new measurements.
  const renderGuides = createGuideRenderer(geometry);
  const { audit, guideTargets } = measureGridlines(options, geometry);
  renderGuides(guideTargets);
  return audit;
}

export function gridlines(options?: GridlinesOptions): GridlinesReport[] {
  const { reports, diagnostics } = inspectGridlines(options);

  for (const diagnostic of diagnostics) {
    console.warn(formatDiagnostic(diagnostic));
  }

  return reports;
}

export function probeSource(entry: "console" | "audit" = "console"): string {
  // Emit the complete browser scope for both console pasting and Playwright injection.
  const functions = [
    rejectUnknownKeys,
    createGeometry,
    createLengths,
    styleHints,
    majority,
    measureLayout,
    gapMeasurement,
    createAlignment,
    createSpacing,
    createGuideRenderer,
    measureReferences,
    defaultContainers,
    validateOptions,
    measureGridlines,
    inspectGridlines,
    ...(entry === "console" ? [formatDiagnostic, gridlines, liveGridlines] : []),
  ];

  const declarations = functions.map((fn) => fn.toString()).join("\n\n");
  if (entry === "audit")
    return `window.__gridlinesAudit = (() => {\n${declarations}\nreturn inspectGridlines;\n})();`;
  return `(() => {\n${declarations}\nwindow.__gridlinesStop?.();\nwindow.__gridlinesLive = liveGridlines;\nwindow.__gridlines = gridlines;\nwindow.__gridlinesAudit = inspectGridlines;\n})();`;
}

if (import.meta.main) process.stdout.write(probeSource());
