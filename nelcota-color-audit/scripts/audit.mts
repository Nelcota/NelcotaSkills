import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { parseColorPlan } from "./plan.mts";
import { auditColors } from "./run.mts";

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { strict: { type: "boolean" } },
  });
  const [url, planPath, output] = positionals;

  if (!url || !planPath || !output || positionals.length !== 3) {
    throw new Error("usage: node audit.mts <url> <plan.json|-> <out-dir> [--strict]");
  }

  const target = new URL(url);
  if (!["http:", "https:", "file:"].includes(target.protocol)) {
    throw new Error("Use an HTTP, HTTPS, or file URL");
  }

  const input: unknown =
    planPath === "-" ? {} : JSON.parse(readFileSync(planPath, "utf8").replace(/^\uFEFF/, ""));
  const plan = parseColorPlan(input);
  const strict = values.strict ?? false;
  const outDir = resolve(output);
  const require = createRequire(join(resolve(process.env.PW_DIR || process.cwd()), "package.json"));
  const { chromium }: typeof import("playwright") = require("playwright");
  const executablePath = process.env.CHROMIUM_PATH;
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch(executablePath ? { executablePath } : {});

  try {
    const audit = await auditColors(browser, target.href, plan, { outDir });
    const { summary } = audit;
    const passed =
      audit.error === null &&
      summary.failed === 0 &&
      (!strict ||
        (summary.review === 0 &&
          summary.unmeasured === 0 &&
          audit.coverage.notReachedCount === 0 &&
          audit.coverage.scopeGaps.length === 0));
    const reportPath = join(outDir, "color-audit.json");
    const report = {
      url: target.href,
      level: plan.level,
      viewport: plan.viewport,
      strict,
      passed,
      ...audit,
    };

    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
    console.log(
      JSON.stringify(
        {
          url: report.url,
          level: report.level,
          strict,
          passed,
          error: audit.error,
          summary,
          report: reportPath,
          coverage: { ...audit.coverage, notReached: audit.coverage.notReached.slice(0, 10) },
          problems: audit.checks.filter(
            ({ status }) => status === "failed" || status === "review" || status === "unmeasured",
          ),
        },
        null,
        2,
      ),
    );

    if (audit.error !== null) throw new Error(audit.error);
    if (!passed) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  });
}
