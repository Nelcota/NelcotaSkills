// Loads a page in headless Chromium, runs the probe, saves a 2x capture with
// the guides drawn and the measurements as JSON, and prints a summary.
//
//   PW_DIR=<dir with playwright> node audit.mts <url> <outDir> [width=1440] [prep.mts] [--strict]
//
// The optional prep module default-exports async (page) => {} to open a menu,
// switch a tab or sign in before measuring.
//
// Optional environment:
//   CHROMIUM_PATH  use an existing Chromium build instead of Playwright's
//   SCHEME         light | dark (default: no preference)
//   SETTLE_MS      wait after load before measuring (default 3000)
//   CONTAINERS     CSS selectors to measure instead of the defaults
//   SPACING        JSON array of optional spacing rules (selector, row, column)
//   TAG            suffix for the output file names
import { createRequire } from "node:module";
import { writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import type { Page } from "playwright";
import { probeSource } from "./probe.mts";
import type { GridlinesReport } from "./probe.mts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { strict: { type: "boolean" } },
});
const [url, outDir, width = "1440", prepPath] = positionals;

if (!url || !outDir || positionals.length > 4) {
  console.error("usage: node audit.mts <url> <outDir> [width] [prep.mts] [--strict]");
  process.exit(2);
}

const require = createRequire(join(resolve(process.env.PW_DIR || process.cwd()), "package.json"));
const { chromium }: typeof import("playwright") = require("playwright");

const spacing: unknown = process.env.SPACING ? JSON.parse(process.env.SPACING) : undefined;
const colorScheme = process.env.SCHEME || "no-preference";
if (colorScheme !== "light" && colorScheme !== "dark" && colorScheme !== "no-preference") {
  throw new Error("SCHEME must be light, dark or no-preference");
}

const { protocol, pathname } = new URL(url);
const target = protocol === "file:" ? (pathname.split("/").pop() ?? "") : pathname;
const slug = `${target.replace(/\W+/g, "-").replace(/^-|-$/g, "") || "root"}-${width}${process.env.TAG ? `-${process.env.TAG}` : ""}`;

const executablePath = process.env.CHROMIUM_PATH;
const browser = await chromium.launch(executablePath ? { executablePath } : {});
let result: GridlinesReport[];
let warnings = 0;

try {
  const page = await browser.newPage({
    viewport: { width: +width, height: 900 },
    deviceScaleFactor: 2,
    colorScheme,
  });

  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 240_000 });
  await page.waitForTimeout(+(process.env.SETTLE_MS || 3000));

  if (prepPath) {
    const prep: (page: Page) => Promise<void> = (
      await import(pathToFileURL(resolve(prepPath)).href)
    ).default;
    await prep(page);
  }

  await page.addScriptTag({ content: probeSource() });
  page.on("console", (message) => {
    if (message.type() === "warning" && message.text().startsWith("[gridlines] ")) {
      warnings++;
      console.warn(message.text());
    }
  });

  result = await page.evaluate((options) => window.__gridlines(options), {
    containers: process.env.CONTAINERS || undefined,
    spacing,
  });

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, `${slug}.json`), JSON.stringify(result, null, 1));
  await page.screenshot({ path: join(outDir, `${slug}.png`) });
} finally {
  await browser.close();
}

for (const c of result) {
  const fmt = (v: number | undefined) => (v === undefined ? "-" : `${v}px`);
  const { lead, box, iconCentre, label, trailing, trailCentre } = c.lines;

  console.log(`\n## ${c.container}  x${c.x} w${c.w}`);
  console.log(
    `   lead ${fmt(lead)}  box ${fmt(box)}  icon centre ${fmt(iconCentre)}  label ${fmt(label)}  trailing ${fmt(trailing)}  trailing centre ${fmt(trailCentre)}`,
  );

  for (const o of c.outliers)
    console.log(`   MISS y${o.y} ${o.edge}: ${o.px}px vs ${o.line}px  ${o.item}`);

  if (c.spacing) {
    const { expected, gaps } = c.spacing;
    console.log(
      `   spacing row ${fmt(expected.row)}  column ${fmt(expected.column)}  (${gaps.length} measured)`,
    );
    for (const gap of gaps.filter((g) => g.miss))
      console.log(
        `   MISS ${gap.axis} gap: ${gap.px}px vs ${gap.expected}px  ${gap.from} → ${gap.to}`,
      );
  }
}
console.log(`\ncapture: ${join(outDir, `${slug}.png`)}`);

const totals = result.reduce(
  (totals, { rows, outliers, spacing }) => {
    const gaps = spacing?.gaps ?? [];
    return {
      rows: totals.rows + rows.length,
      gaps: totals.gaps + gaps.length,
      deviations: totals.deviations + outliers.length + gaps.filter(({ miss }) => miss).length,
    };
  },
  { rows: 0, gaps: 0, deviations: 0 },
);
console.log(
  `Measured ${totals.rows} alignment rows and ${totals.gaps} gaps. Deviations: ${totals.deviations}.`,
);

const noMeasurements = totals.rows + totals.gaps === 0;
const strictFailure = values.strict && (totals.deviations > 0 || warnings > 0);

if (noMeasurements) {
  console.warn("No measurements. Check the selectors and make sure the target content is visible.");
}

if (noMeasurements || strictFailure) {
  process.exitCode = 1;
}
