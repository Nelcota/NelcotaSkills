// Loads a page in headless Chromium, runs the probe, saves a 2x capture with
// the guides drawn and the measurements as JSON, and prints a summary.
//
//   node audit.mts <url> <outDir> [width=1440] [prep.mts] [--strict] [--evidence]
//   node audit.mts <url> <outDir> --plan <plan.json> [--prep <prep.mts>] [--strict] [--evidence]
//
// The optional prep module default-exports async (page) => {} to open a menu,
// switch a tab or sign in before measuring.
//
// Optional environment:
//   CHROMIUM_PATH  use an existing Chromium build instead of Playwright's
//   SCHEME         light | dark (default: no preference)
//   SETTLE_MS      wait after load before measuring (default 3000)
//   CONTAINERS     CSS selectors to measure instead of the defaults
//   ALIGNMENT   JSON array of explicit reference rules
//   SPACING        JSON array of optional spacing rules (selector, row, column)
//   TAG            suffix for the output file names
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import type { Browser, BrowserContextOptions, Page } from "playwright";
import { writeFindings } from "./evidence.mts";
import { gridlineDeviations } from "./comparison.mts";
import type { ViewportReport } from "./comparison.mts";
import { parsePlan } from "./plan.mts";
import type { ViewportPlan } from "./plan.mts";
import { formatDiagnostic, probeSource } from "./probe.mts";
import type { GridlinesAudit } from "./probe.mts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    strict: { type: "boolean" }, evidence: { type: "boolean" },
    plan: { type: "string" }, prep: { type: "string" },
  },
});
const [url, outDir, width = "1440", prepPath] = positionals;

if (!url || !outDir || positionals.length > 4 ||
  (values.plan && positionals.length > 2) || (values.prep && prepPath)) {
  console.error("usage: node audit.mts <url> <outDir> [width] [prep.mts] [--plan plan.json] [--prep prep.mts] [--strict] [--evidence]");
  process.exit(2);
}

const require = createRequire(join(resolve(process.env.PW_DIR || process.cwd()), "package.json"));
const { chromium }: typeof import("playwright") = require("playwright");

const viewports: ViewportPlan[] = values.plan
  ? parsePlan(JSON.parse(readFileSync(values.plan, "utf8")))
  : [{
      name: "default",
      width: +width,
      height: 900,
      containers: process.env.CONTAINERS || undefined,
      alignment: process.env.ALIGNMENT ? JSON.parse(process.env.ALIGNMENT) : undefined,
      spacing: process.env.SPACING ? JSON.parse(process.env.SPACING) : undefined,
    }];
const colorScheme = process.env.SCHEME || "no-preference";
if (colorScheme !== "light" && colorScheme !== "dark" && colorScheme !== "no-preference") {
  throw new Error("SCHEME must be light, dark or no-preference");
}

function outputPart(label: string, identity: string, max: number, alwaysHash = false): string {
  const safe = label.replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "") || "root";
  if (!alwaysHash && safe.length <= max) return safe;
  const hash = createHash("sha256").update(identity).digest("hex").slice(0, 12);
  return `${safe.slice(0, max - hash.length - 1).replace(/-+$/g, "")}-${hash}`;
}

const parsedUrl = new URL(url);
const { protocol, pathname } = parsedUrl;
const target = protocol === "data:" ? "inline" : protocol === "file:" ? (pathname.split("/").pop() ?? "") : pathname;
const targetSlug = outputPart(target, parsedUrl.href, 40,
  protocol !== "file:" || Boolean(parsedUrl.search || parsedUrl.hash));
const rawTag = process.env.TAG;
const tag = rawTag ? `-${outputPart(rawTag, rawTag, 24, !/^[a-z0-9_-]+$/i.test(rawTag))}` : "";

let prep: ((page: Page) => unknown) | undefined;

const prepModule = values.prep ?? prepPath;
if (prepModule) {
  const file = resolve(prepModule);
  const exported: unknown = (await import(pathToFileURL(file).href)).default;

  if (typeof exported !== "function") {
    throw new Error(`Expected a default-exported function in prep module: ${file}`);
  }

  prep = (page) => exported(page);
}

async function captureViewport(
  browser: Browser,
  viewport: ViewportPlan,
  settings: {
    url: string;
    outDir: string;
    slug: string;
    colorScheme: NonNullable<BrowserContextOptions["colorScheme"]>;
  },
) {
  const { url, outDir, slug, colorScheme } = settings;
  const { width, height, containers, spacing, alignment } = viewport;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme });
  const report = `${slug}.json`;
  const screenshot = `${slug}.png`;

  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 240_000 });
    await page.waitForTimeout(+(process.env.SETTLE_MS || 3000));
    await prep?.(page);

    // Standalone SVG and XML documents may have no head for addScriptTag.
    await page.evaluate(probeSource("audit"));
    const audit = await page.evaluate((options) => window.__gridlinesAudit(options), { containers, spacing, alignment });

    writeFileSync(join(outDir, report), JSON.stringify(audit.reports, null, 1));
    const image = await page.screenshot({ path: join(outDir, screenshot) });

    return { audit, report, screenshot, image };
  } finally {
    await page.close();
  }
}

function printSummary(audit: GridlinesAudit, screenshot: string) {
  const formatPixels = (value: number | undefined) => (value === undefined ? "-" : `${Number(value.toFixed(2))}px`);

  for (const report of audit.reports) {
    const { lead, box, iconCentre, label, trailing, trailCentre } = report.lines;

    console.log(`\n## ${report.container}  x${report.x} w${report.w}`);
    console.log(
      `   lead ${formatPixels(lead)}  box ${formatPixels(box)}  icon centre ${formatPixels(iconCentre)}  label ${formatPixels(label)}  trailing ${formatPixels(trailing)}  trailing centre ${formatPixels(trailCentre)}`,
    );

    for (const outlier of report.outliers) {
      const { y, edge, px, line, item } = outlier;
      console.log(`   MISS y${y} ${edge}: ${formatPixels(px)} vs ${formatPixels(line)}  ${item}`);
    }

    for (const check of report.measurements) {
      if (!("axis" in check) || !check.miss) continue;
      console.log(`   MISS ${check.location}: ${formatPixels(check.measuredPx)} vs ${formatPixels(check.expectedPx)}`);
    }

    if (!report.spacing) continue;

    const { expected, gaps } = report.spacing;
    console.log(
      `   spacing row ${formatPixels(expected.row)}  column ${formatPixels(expected.column)}  (${gaps.length} measured)`,
    );

    for (const gap of gaps.filter(({ miss }) => miss)) {
      console.log(`   MISS ${gap.axis} gap: ${formatPixels(gap.px)} vs ${formatPixels(gap.expected)}  ${gap.from} → ${gap.to}`);
    }
  }
  console.log(`\ncapture: ${screenshot}`);

  const totals = audit.reports.reduce(
    (totals, { rows, spacing, measurements }) => ({
      rows: totals.rows + rows.length,
      gaps: totals.gaps + (spacing?.gaps.length ?? 0),
      references: totals.references + measurements.filter((check) => "axis" in check).length,
      deviations: totals.deviations + measurements.filter(({ miss }) => miss).length,
      checks: totals.checks + measurements.length,
    }),
    { rows: 0, gaps: 0, references: 0, deviations: 0, checks: 0 },
  );
  const references = totals.references ? ", and " + totals.references + " explicit reference checks" : "";
  console.log("Measured " + totals.rows + " alignment rows and " + totals.gaps + " gaps" +
    references + ". Deviations: " + totals.deviations + ".");

  return { measured: totals.checks, deviations: totals.deviations };
}

const executablePath = process.env.CHROMIUM_PATH;
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch(executablePath ? { executablePath } : {});
const outputs: ViewportReport[] = [];

try {
  for (const viewport of viewports) {
    const { name, height } = viewport;
    const suffix = values.plan ? `${outputPart(name, name, 28)}-${viewport.width}x${height}` : width;
    const slug = `${targetSlug}-${suffix}${tag}`;

    const { audit, report, screenshot, image } = await captureViewport(browser, viewport, { url, outDir, slug, colorScheme });
    const diagnostics = audit.diagnostics.map(formatDiagnostic);

    for (const diagnostic of diagnostics) {
      console.warn(diagnostic);
    }

    const totals = printSummary(audit, join(outDir, screenshot));
    const coverageReport = `${slug}-coverage.json`;
    writeFileSync(join(outDir, coverageReport), JSON.stringify({
      name, width: viewport.width, height,
      status: !totals.measured ? "unmeasured" : diagnostics.length ? "partial" : "measured",
      coverage: audit.coverage, diagnostics,
    }, null, 2));

    if (!totals.measured) {
      console.warn("No measurements. Check the selectors and make sure the target content is visible.");
    }

    if (!totals.measured || (values.strict && (totals.deviations || diagnostics.length))) {
      process.exitCode = 1;
    }

    const measurements = audit.reports.flatMap((report) => report.measurements);
    const evidence = values.evidence
      ? await writeFindings(browser, image, { width: viewport.width, height }, outDir, slug,
        measurements.filter(({ miss }) => miss))
      : new Map();
    if (values.evidence) console.log("findings: " + join(outDir, slug + "-findings.json"));

    outputs.push({
      name,
      width: viewport.width,
      height,
      report,
      screenshot,
      measured: totals.measured,
      diagnostics,
      coverage: audit.coverage,
      coverageReport,
      deviations: gridlineDeviations(measurements, evidence),
      measurements: measurements.map(({ point: _, referencePoint: __, ...measurement }) => measurement),
    });
  }

  if (values.plan) {
    const manifest = join(outDir, "gridlines.json");
    writeFileSync(manifest, JSON.stringify({ version: 2, viewports: outputs }, null, 2));
    console.log(`manifest: ${manifest}`);
  }
} finally {
  await browser.close();
}
