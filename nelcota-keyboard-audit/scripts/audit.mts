import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { auditModal } from "./modal.mts";
import { parseModalPlan, planSelectors } from "./plan.mts";

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { "capture-focus": { type: "boolean" } },
  });
  const [url, planPath, output] = positionals;

  if (!url || !planPath || !output || positionals.length !== 3) {
    throw new Error("usage: node audit.mts <url> <plan.json> <out-dir> [--capture-focus]");
  }

  const target = new URL(url);
  if (!["http:", "https:", "file:"].includes(target.protocol)) {
    throw new Error("Use an HTTP, HTTPS, or file URL");
  }

  const plan = parseModalPlan(JSON.parse(readFileSync(planPath, "utf8").replace(/^\uFEFF/, "")));
  const outDir = resolve(output);
  const require = createRequire(join(resolve(process.env.PW_DIR || process.cwd()), "package.json"));
  const { chromium }: typeof import("playwright") = require("playwright");
  const executablePath = process.env.CHROMIUM_PATH;
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch(executablePath ? { executablePath } : {});

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    context.setDefaultTimeout(plan.timeoutMs);
    const page = await context.newPage();
    const invalid = await page.evaluate(
      (entries) =>
        entries.find(([, selector]) => {
          try {
            document.createDocumentFragment().querySelector(selector);
            return false;
          } catch {
            return true;
          }
        }),
      planSelectors(plan),
    );
    if (invalid)
      throw new Error(`Invalid CSS selector in ${invalid[0]}: ${JSON.stringify(invalid[1])}`);
    await page.goto(target.href, { waitUntil: "load", timeout: 30_000 });
    const captureFocus = values["capture-focus"] ?? false;
    const audit = await auditModal(page, plan, { outDir, captureFocus });
    const report = {
      url: target.href,
      ...audit,
      focusVisibility: {
        status: "manual-review-required",
        passingStepCaptures: captureFocus,
        screenshots: audit.steps.flatMap(({ screenshot }) => screenshot ?? []),
      },
    };
    const json = JSON.stringify(report, null, 2);

    writeFileSync(join(outDir, "keyboard-audit.json"), `${json}\n`);
    console.log(json);

    if (audit.error !== null) throw new Error(audit.error);
    if (!report.passed) process.exitCode = 1;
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
