import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { auditForm } from "./form.mts";
import { parseFormPlan, resolveIgnoreWrites } from "./plan.mts";

async function main() {
  const [url, planPath, output, ...extra] = process.argv.slice(2);

  if (!url || !planPath || !output || extra.length) {
    throw new Error("usage: node audit.mts <url> <plan.json> <out-dir>");
  }

  const target = new URL(url);
  if (!["http:", "https:"].includes(target.protocol)) throw new Error("Use an HTTP or HTTPS URL");

  const plan = parseFormPlan(JSON.parse(readFileSync(planPath, "utf8").replace(/^\uFEFF/, "")));
  resolveIgnoreWrites(plan, target);
  const outDir = resolve(output);
  const require = createRequire(join(resolve(process.env.PW_DIR || process.cwd()), "package.json"));
  const { chromium }: typeof import("playwright") = require("playwright");
  const executablePath = process.env.CHROMIUM_PATH;
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch(executablePath ? { executablePath } : {});

  try {
    const audit = await auditForm(browser, target, plan, outDir);
    const report = JSON.stringify({ url: target.href, ...audit }, null, 2);

    writeFileSync(join(outDir, "form-audit.json"), `${report}\n`);
    console.log(report);

    if (!audit.passed) process.exitCode = 1;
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
