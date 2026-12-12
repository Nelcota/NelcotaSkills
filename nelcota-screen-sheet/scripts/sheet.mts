import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { captureScreens, errorText } from "./capture.mts";
import type { Shot } from "./capture.mts";
import { buildSheets } from "./contact-sheet.mts";
import { buildCoverage } from "./coverage.mts";
import type { DiscoveryReport } from "./coverage.mts";
import { parsePlan } from "./plan.mts";
import { prepareScreens, readDiscoverySources } from "./screen-queue.mts";

export type { Shot } from "./capture.mts";
export type { SheetPlan } from "./plan.mts";

export type SheetReport = {
  baseUrl: string;
  outDir: string;
  sheets: string[];
  shots: Shot[];
  coverage: string;
  discovery?: DiscoveryReport;
};

function readArguments() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      "allow-actions": { type: "boolean" },
      "project-root": { type: "string" },
      "require-coverage": { type: "boolean" },
    },
  });
  const [baseUrl, planFile, outArg] = positionals;

  if (positionals.length !== 3 || !baseUrl || !planFile || !outArg) {
    throw new Error(
      "usage: node sheet.mts <base-url> <plan.json or -> <out-dir> [--allow-actions] [--project-root <dir>] [--require-coverage]",
    );
  }

  return {
    baseUrl,
    planFile,
    outDir: resolve(outArg),
    allowActions: values["allow-actions"] ?? false,
    requireCoverage: values["require-coverage"] ?? false,
    projectRoot: {
      path: resolve(values["project-root"] ?? process.cwd()),
      explicitlySet: values["project-root"] !== undefined,
    },
  };
}

function hasIssues({ discovery, shots }: SheetReport): boolean {
  if (discovery?.limitReached || discovery?.warnings.length) return true;

  return shots.some(({ status }) => status === "issues" || status === "failed");
}

async function main() {
  const { baseUrl, planFile, outDir, allowActions, projectRoot, requireCoverage } = readArguments();
  const input: unknown =
    planFile === "-" ? {} : JSON.parse(readFileSync(planFile, "utf8").replace(/^\uFEFF/, ""));
  const plan = parsePlan(input);
  const base = new URL(baseUrl);

  if (!["http:", "https:", "file:"].includes(base.protocol)) {
    throw new Error("Use an HTTP, HTTPS or file URL");
  }

  if (!statSync(projectRoot.path, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`Project root is not a directory: ${projectRoot.path}`);
  }

  const sources = readDiscoverySources(plan, base, projectRoot);

  mkdirSync(outDir, { recursive: true });

  const playwrightDir = resolve(process.env.PW_DIR || process.cwd());
  const require = createRequire(join(playwrightDir, "package.json"));
  const { chromium }: typeof import("playwright") = require("playwright");
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});

  try {
    const queue = await prepareScreens(browser, plan, base, sources);

    if (!queue.hasPending()) {
      throw new Error("Discovery found no screen URLs");
    }

    const shots = await captureScreens(browser, plan, queue.take, {
      base,
      outDir,
      allowActions,
      hooks: queue.hooks,
    });

    const discovery = queue.report?.(shots);
    const sheets = await buildSheets(browser, plan, shots, outDir);
    const coverage = buildCoverage(shots, queue.origins, discovery);
    const manifestPath = join(outDir, "coverage.json");
    writeFileSync(manifestPath, JSON.stringify(coverage, null, 2));

    const report: SheetReport = {
      baseUrl,
      outDir,
      sheets,
      shots,
      coverage: manifestPath,
      ...(discovery && { discovery }),
    };

    console.log(JSON.stringify(report, null, 2));

    if (hasIssues(report) || (requireCoverage && !coverage.complete)) {
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(errorText(error));
    process.exitCode = 2;
  });
}
