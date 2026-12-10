import { createAlignment } from "./alignment.mts";
import type { Alignment } from "./alignment.mts";
import { createGeometry } from "./geometry.mts";
import { createGuideRenderer } from "./guides.mts";
import { measureReferences } from "./references.mts";
import type { Measurement } from "./measurement.mts";
import { createSpacing } from "./spacing.mts";
import type { SpacingReport } from "./spacing.mts";

export interface GridlinesOptions {
  draw?: boolean;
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
  source: "CONTAINERS" | "SPACING" | "ALIGNMENT";
  selector: string;
  reason?: string;
};

export type GridlinesAudit = {
  reports: GridlinesReport[];
  diagnostics: GridlinesDiagnostic[];
};

declare global {
  interface Window {
    __gridlines: typeof gridlines;
    __gridlinesAudit: typeof inspectGridlines;
  }
}

function findContainers(selector?: string): Element[] {
  const defaults = [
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
  ];

  return [...document.querySelectorAll(selector || defaults.join(", "))].filter(
    (container) => {
      if (selector || container.matches("dialog[open]")) return true;

      const bounds = container.getBoundingClientRect();
      return bounds.width > 120 && bounds.height > 24;
    },
  );
}

export function formatDiagnostic({ source, selector, reason = "selector matched no containers" }: GridlinesDiagnostic): string {
  return `[gridlines] ${source} ${reason}: ${selector}`;
}

function inspectGridlines(options: GridlinesOptions = {}): GridlinesAudit {
  if (options === null || typeof options !== "object" || Array.isArray(options)) {
    throw new TypeError("Gridlines options must be an object.");
  }

  if (options.draw !== undefined && typeof options.draw !== "boolean") {
    throw new TypeError("Gridlines draw option must be a boolean.");
  }

  if (options.containers !== undefined && typeof options.containers !== "string") {
    throw new TypeError("Gridlines containers option must be a selector string.");
  }

  const draw = options.draw !== false;
  const tolerance = 1;

  const guides = createGuideRenderer();
  const geometry = createGeometry();
  const spacing = createSpacing(geometry, tolerance);
  const measureAlignment = createAlignment(tolerance);

  const { targets: spacingTargets, unmatchedSelectors, hiddenSelectors } = spacing.readTargets(options.spacing);
  const { targets: referenceTargets, diagnostics: referenceDiagnostics } =
    measureReferences(options.alignment, geometry, tolerance);
  const explicitOnly = !options.containers && Array.isArray(options.alignment) && options.alignment.length > 0;
  const containers = explicitOnly ? [] : findContainers(options.containers);
  const inferredContainers = new Set([...containers, ...spacingTargets.keys()]);
  const identity = (element: Element) => geometry.elementKey(element, geometry.elementName(element));
  const ambiguousContainers = geometry.ambiguousKeys([...inferredContainers].map(identity));
  const diagnostics: GridlinesDiagnostic[] = unmatchedSelectors.map((selector) => ({
    source: "SPACING",
    selector,
  }));

  for (const selector of hiddenSelectors) {
    diagnostics.push({ source: "SPACING", selector, reason: "selector matched no visible containers" });
  }

  if (options.containers && !containers.length) {
    diagnostics.push({ source: "CONTAINERS", selector: options.containers });
  }

  diagnostics.push(...referenceDiagnostics);

  const reports: GridlinesReport[] = [];

  for (const container of new Set([...inferredContainers, ...referenceTargets.keys()])) {
    const bounds = container.getBoundingClientRect();
    if (!bounds.width || !bounds.height || !geometry.isVisible(container)) continue;

    const containerName = geometry.elementName(container);
    const containerKey = identity(container);
    const context = { key: containerKey, name: container.id ? "#" + container.id : containerName };
    const items = inferredContainers.has(container) ? geometry.readItems(container, bounds) : [];
    const flexCentres = items.length ? geometry.flexRowCentres(container) : [];
    const { measurements, ...alignment } = measureAlignment(
      items, bounds, flexCentres, context, geometry.ambiguousKeys(items.map(({ key }) => key)),
    );
    const expected = spacingTargets.get(container);
    const gaps = expected && spacing.measure(container, expected);
    if (expected && gaps) {
      const measuredAxes = new Set(gaps.map(({ gap }) => gap.axis));
      for (const axis of ["row", "column"] as const) {
        if (expected[axis] !== undefined && !measuredAxes.has(axis)) {
          diagnostics.push({ source: "SPACING", selector: context.name, reason: "no measurable " + axis + " pairs in" });
        }
      }
    }
    const explicit = referenceTargets.get(container) ?? [];
    for (const { gap, keys, ambiguous, edge, nextStart, overlap } of gaps ?? []) {
      const cross = (overlap[0] + overlap[1]) / 2;
      const horizontal = gap.axis === "column";
      measurements.push({
        key: JSON.stringify([containerKey, "spacing", gap.axis, keys]),
        location: [context.name, gap.from + " to " + gap.to, gap.axis + " gap"].join(" / "),
        measuredPx: gap.px,
        expectedPx: gap.expected,
        miss: gap.miss,
        point: horizontal ? { x: nextStart, y: cross } : { x: cross, y: nextStart },
        referencePoint: horizontal ? { x: edge + gap.expected, y: cross } : { x: cross, y: edge + gap.expected },
        ...(ambiguous && { ambiguous: true }),
      });
    }

    reports.push({
      container: containerName,
      x: Math.round(bounds.left),
      w: Math.round(bounds.width),
      ...alignment,
      measurements: [
        ...measurements.map<Measurement>((check) =>
          ambiguousContainers.has(containerKey) ? { ...check, ambiguous: true } : check),
        ...explicit,
      ],
      ...(expected && gaps && { spacing: { expected, gaps: gaps.map(({ gap }) => gap) } }),
    });

    if (!draw) continue;

    if (gaps) guides.drawSpacing(container, gaps);
    guides.drawAlignment(container, bounds, alignment.lines);
    for (const check of explicit) guides.drawReference(container, bounds, check);
  }

  guides.showLayers();
  return { reports, diagnostics };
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
    createGeometry,
    createAlignment,
    createSpacing,
    createGuideRenderer,
    measureReferences,
    findContainers,
    inspectGridlines,
    ...(entry === "console" ? [formatDiagnostic, gridlines] : []),
  ];

  const declarations = functions.map((fn) => fn.toString()).join("\n\n");
  const target = entry === "console" ? "__gridlines" : "__gridlinesAudit";
  const run = entry === "console" ? "gridlines" : "inspectGridlines";

  return `window.${target} = (() => {\n${declarations}\nreturn ${run};\n})();`;
}

if (import.meta.main) process.stdout.write(probeSource());
