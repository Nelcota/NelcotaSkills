import { createAlignment } from "./alignment.mts";
import type { Alignment } from "./alignment.mts";
import { createGeometry } from "./geometry.mts";
import { createGuideRenderer } from "./guides.mts";
import { createSpacing } from "./spacing.mts";
import type { SpacingReport } from "./spacing.mts";

export interface GridlinesOptions {
  draw?: boolean;
  containers?: string | undefined;
  spacing?: unknown;
}

export type GridlinesReport = Alignment & {
  container: string;
  x: number;
  w: number;
  spacing?: SpacingReport;
};

type GridlinesDiagnostic = {
  source: "CONTAINERS" | "SPACING";
  selector: string;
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

export function formatDiagnostic({ source, selector }: GridlinesDiagnostic): string {
  return `[gridlines] ${source} selector matched no containers: ${selector}`;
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

  const { targets: spacingTargets, unmatchedSelectors } = spacing.readTargets(options.spacing);
  const containers = findContainers(options.containers);
  const diagnostics: GridlinesDiagnostic[] = unmatchedSelectors.map((selector) => ({
    source: "SPACING",
    selector,
  }));

  if (options.containers && !containers.length) {
    diagnostics.push({ source: "CONTAINERS", selector: options.containers });
  }

  const reports: GridlinesReport[] = [];

  for (const container of new Set([...containers, ...spacingTargets.keys()])) {
    const bounds = container.getBoundingClientRect();
    if (!bounds.width || !bounds.height || !geometry.isVisible(container)) continue;

    const items = geometry.readItems(container, bounds);
    const flexCentres = geometry.flexRowCentres(container);
    const alignment = measureAlignment(items, bounds, flexCentres);

    const containerName = geometry.elementName(container);
    const expected = spacingTargets.get(container);
    const gaps = expected && spacing.measure(container, expected);

    reports.push({
      container: containerName,
      x: Math.round(bounds.left),
      w: Math.round(bounds.width),
      ...alignment,
      ...(expected && gaps && { spacing: { expected, gaps: gaps.map(({ gap }) => gap) } }),
    });

    if (!draw) continue;

    if (gaps) guides.drawSpacing(container, gaps);
    guides.drawAlignment(container, bounds, alignment.lines);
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
