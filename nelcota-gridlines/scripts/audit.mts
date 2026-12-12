// Loads a page in headless Chromium, runs the probe, saves a 2x capture with
// the guides drawn and the measurements as JSON, and prints a summary.
//
//   node audit.mts <url> <outDir> [width=1440] [prep.mts] [--strict] [--evidence]
//   node audit.mts <url> <outDir> --plan <plan.json> [--prep <prep.mts>] [--strict] [--evidence]
//
// The optional prep module default-exports async (page) => {} to open a menu,
// switch a tab or sign in before measuring.
//
// Exit codes: 0 measured, 1 no measurements or a --strict failure, 2 invalid input or no
// usable Playwright or Chromium, 3 the page failed to load, the prep module threw or the
// output could not be written.
//
// Optional environment:
//   CHROMIUM_PATH  use an existing Chromium build instead of Playwright's
//   SCHEME         light | dark (default: no preference)
//   SETTLE_MS      wait after DOMContentLoaded, before the prep module (default 3000)
//   CONTAINERS     CSS selectors to measure instead of the defaults (single viewport only)
//   ALIGNMENT      JSON array of explicit reference rules (single viewport only)
//   SPACING        JSON array of optional spacing rules (single viewport only)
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
import { dimension, parsePlan } from "./plan.mts";
import type { ViewportPlan } from "./plan.mts";
import { formatDiagnostic, probeSource } from "./probe.mts";
import type { GridlinesAudit } from "./probe.mts";

const usage = "usage: node audit.mts <url> <outDir> [width] [prep.mts] [--plan plan.json] [--prep prep.mts] [--strict] [--evidence]";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function fail(message: string): never {
  console.error(message);
  process.exit(2);
}

function readArgs() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        strict: { type: "boolean" }, evidence: { type: "boolean" },
        plan: { type: "string" }, prep: { type: "string" },
      },
    });
  } catch (error) {
    return fail(errorMessage(error) + "\n" + usage);
  }
}

function readJson(name: string, text: string | undefined): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (error) {
    return fail(`${name} must be valid JSON: ${errorMessage(error)}`);
  }
}

function readPlan(path: string): ViewportPlan[] {
  try {
    return parsePlan(JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, "")));
  } catch (error) {
    return fail(`Invalid Gridlines plan ${path}: ${errorMessage(error)}`);
  }
}

const { values, positionals } = readArgs();
const [url = "", outDir = "", width = "1440", prepPath] = positionals;

if (!url || !outDir || positionals.length > 4 ||
  (values.plan && positionals.length > 2) || (values.prep && prepPath)) {
  fail(usage);
}

if (values.plan === "") fail(`--plan needs a plan file\n${usage}`);

if (!values.plan && !(/^[1-9]\d*$/.test(width) && dimension(Number(width)))) {
  fail(`Width must be an integer from 200 to 4000 CSS px, got: ${width}`);
}

const ignored = ["CONTAINERS", "SPACING", "ALIGNMENT"].filter((name) => process.env[name]);
if (values.plan && ignored.length) {
  console.warn(`[gridlines] --plan ignores ${ignored.join(", ")}. Put these settings in the plan.`);
}

const viewports: ViewportPlan[] = values.plan
  ? readPlan(values.plan)
  : [{
      name: "default",
      width: Number(width),
      height: 900,
      containers: process.env.CONTAINERS || undefined,
      alignment: readJson("ALIGNMENT", process.env.ALIGNMENT),
      spacing: readJson("SPACING", process.env.SPACING),
    }];
const scheme = process.env.SCHEME || "no-preference";
const colorScheme = scheme === "light" || scheme === "dark" || scheme === "no-preference"
  ? scheme : fail(`SCHEME must be light, dark or no-preference, got: ${scheme}`);
const settleMs = Number(process.env.SETTLE_MS || 3000);
if (!Number.isFinite(settleMs) || settleMs < 0) {
  fail(`SETTLE_MS must be a non-negative number of milliseconds, got: ${process.env.SETTLE_MS}`);
}

function outputPart(label: string, identity: string, max: number, alwaysHash = false): string {
  const safe = label.replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "") || "root";
  if (!alwaysHash && safe.length <= max) return safe;
  const hash = createHash("sha256").update(identity).digest("hex").slice(0, 12);
  return `${safe.slice(0, max - hash.length - 1).replace(/-+$/g, "")}-${hash}`;
}

if (/^[a-z]:[\\/]/i.test(url)) {
  fail(`Pass a file URL instead of a Windows path, for example ${pathToFileURL(url).href}`);
}
const parsedUrl = URL.parse(url) ?? fail(`Invalid URL: ${url}`);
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
  let exported: unknown;
  try {
    exported = (await import(pathToFileURL(file).href)).default;
  } catch (error) {
    fail(`Could not load prep module ${file}: ${errorMessage(error)}`);
  }

  if (typeof exported !== "function") {
    fail(`Expected a default-exported function in prep module: ${file}`);
  }

  const run = exported;
  prep = (page) => run(page);
}

// Playwright loads only after every argument is valid, so a missing installation cannot hide an input error.
const playwrightDir = resolve(process.env.PW_DIR || process.cwd());
let chromium: typeof import("playwright").chromium;
try {
  ({ chromium } = createRequire(join(playwrightDir, "package.json"))("playwright"));
} catch (error) {
  fail(`Could not load Playwright from ${playwrightDir}. Set PW_DIR to a directory with node_modules/playwright. ` +
    firstLine(error));
}

function firstLine(error: unknown): string {
  const [line = ""] = errorMessage(error).split("\n");
  return line.replace(/^(?:page|frame|locator|browserType)\.\w+: /, "");
}

// Creates the output folder only before the first file, so a run that fails earlier leaves nothing behind.
function writeOutput(file: string, data: string | Buffer): void {
  try {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, file), data);
  } catch (error) {
    throw new AuditFailure(`Could not write ${join(outDir, file)}: ${firstLine(error)}`);
  }
}

// Runs every option set on a blank page so malformed rules and selectors fail before any capture.
async function invalidOptions(browser: Browser, plans: ViewportPlan[]): Promise<string | undefined> {
  const page = await browser.newPage();
  try {
    await page.evaluate(probeSource("audit"));
    for (const { name, containers, spacing, alignment } of plans) {
      try {
        await page.evaluate((options) => {
          window.__gridlinesAudit(options);
        }, { containers, spacing, alignment, draw: false });
      } catch (error) {
        const [line = ""] = errorMessage(error).split("\n");
        const scope = values.plan ? ` for viewport "${name}"` : "";
        return `Invalid Gridlines options${scope}: ${line.replace(/^page\.evaluate: /, "")}`;
      }
    }
    return undefined;
  } finally {
    await page.close();
  }
}

class AuditFailure extends Error {}

// Wraps a page step so a load or prep failure reports which step failed without a stack trace.
async function step<T>(label: string, action: () => Promise<T> | T): Promise<T> {
  try {
    return await action();
  } catch (error) {
    throw new AuditFailure(`${label}: ${firstLine(error)}`);
  }
}

async function captureViewport(
  browser: Browser,
  viewport: ViewportPlan,
  settings: {
    url: string;
    slug: string;
    colorScheme: NonNullable<BrowserContextOptions["colorScheme"]>;
  },
) {
  const { url, slug, colorScheme } = settings;
  const { width, height, containers, spacing, alignment } = viewport;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme });
  const report = `${slug}.json`;
  const screenshot = `${slug}.png`;

  try {
    await step(`Could not load ${url}`, () => page.goto(url, { waitUntil: "domcontentloaded", timeout: 240_000 }));
    await page.waitForTimeout(settleMs);
    await step("The prep module failed", () => prep?.(page));

    // Standalone SVG and XML documents may have no head for addScriptTag.
    const audit = await step("Could not measure the page", async () => {
      await page.evaluate(probeSource("audit"));
      return page.evaluate((options) => window.__gridlinesAudit(options), { containers, spacing, alignment });
    });

    const image = await step("Could not capture the page", () => page.screenshot());
    writeOutput(report, JSON.stringify(audit.reports, null, 1));
    writeOutput(screenshot, image);

    return { audit, report, screenshot, image };
  } finally {
    await page.close();
  }
}
function printSummary(audit: GridlinesAudit, screenshot: string) {
  const formatPixels = (value: number | undefined) => (value === undefined ? "-" : `${Number(value.toFixed(2))}px`);

  for (const report of audit.reports) {
    const { lead, box, iconCentre, label, trailing, trailCentre } = report.lines;

    console.log(`\n## ${report.container}${report.direction === "rtl" ? " (rtl)" : ""}  x${report.x} w${report.w}`);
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

async function auditViewports(browser: Browser) {
  const outputs: ViewportReport[] = [];
  let error: { viewport: string; message: string } | undefined;

  for (const viewport of viewports) {
    const { name, height } = viewport;
    const suffix = values.plan ? `${outputPart(name, name, 28)}-${viewport.width}x${height}` : width;
    const slug = `${targetSlug}-${suffix}${tag}`;

    try {
      outputs.push(await auditViewport(browser, viewport, slug));
    } catch (failure) {
      if (!(failure instanceof AuditFailure)) throw failure;
      // Keep the viewports already written. The remaining viewports would most likely fail the same way.
      const scope = values.plan ? ` (viewport "${name}")` : "";
      console.error(`${failure.message}${scope}`);
      process.exitCode = 3;
      error = { viewport: name, message: failure.message };
      break;
    }
  }

  if (values.plan) {
    // A failed run still writes the manifest, with the error and the viewports measured before it.
    writeOutput("gridlines.json", JSON.stringify({ version: 2, viewports: outputs, ...(error && { error }) }, null, 2));
    console.log(`manifest: ${join(outDir, "gridlines.json")}`);
  }
}

// Captures one viewport and writes its coverage and findings. Any failed step throws an AuditFailure.
async function auditViewport(browser: Browser, viewport: ViewportPlan, slug: string): Promise<ViewportReport> {
  const { name, height } = viewport;
  const { audit, report, screenshot, image } = await captureViewport(browser, viewport, { url, slug, colorScheme });
  const diagnostics = audit.diagnostics.map(formatDiagnostic);

  for (const diagnostic of diagnostics) {
    console.warn(diagnostic);
  }

  const totals = printSummary(audit, join(outDir, screenshot));
  const coverageReport = `${slug}-coverage.json`;
  writeOutput(coverageReport, JSON.stringify({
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
    ? await step("Could not write the findings", () => writeFindings(browser, image,
      { width: viewport.width, height }, outDir, slug, measurements.filter(({ miss }) => miss)))
    : new Map();
  if (values.evidence) console.log("findings: " + join(outDir, slug + "-findings.json"));

  return {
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
    measurements: measurements.map(({ point: _point, referencePoint: _referencePoint, ...measurement }) => measurement),
  };
}

const executablePath = process.env.CHROMIUM_PATH;
let browser: Browser;
try {
  browser = await chromium.launch(executablePath ? { executablePath } : {});
} catch (error) {
  fail(`Could not launch Chromium${executablePath ? ` from CHROMIUM_PATH ${executablePath}` : ""}. ` +
    `Install it with Playwright or set CHROMIUM_PATH. ${firstLine(error)}`);
}

try {
  const invalid = await invalidOptions(browser, viewports);
  if (invalid) {
    console.error(invalid);
    process.exitCode = 2;
  } else {
    await auditViewports(browser);
  }
} catch (error) {
  // Any other failure after launch, such as an unwritable output folder, also exits with 3 and no stack trace.
  console.error(error instanceof AuditFailure ? error.message : `The audit failed: ${firstLine(error)}`);
  process.exitCode = 3;
} finally {
  await browser.close();
}
