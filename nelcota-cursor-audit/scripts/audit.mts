import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { discoverChecks } from "./discovery.mts";
import { hasFailed, measureChecks } from "./measurement.mts";
import type { PointResult } from "./measurement.mts";
import { parseDiscovery, parsePlan } from "./plan.mts";

export type { PointResult } from "./measurement.mts";
export type { CursorPlan } from "./plan.mts";

function readArguments(args: string[]) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { "allow-drag": { type: "boolean" }, discover: { type: "boolean" } },
  });
  const [url, planPath] = positionals;

  if (!url || !planPath || positionals.length !== 2 || (planPath === "-" && !values.discover)) {
    throw new Error("usage: node audit.mts <url> <plan.json or -> [--discover] [--allow-drag]");
  }

  return { url, planPath, allowDrag: values["allow-drag"] ?? false, discover: values.discover };
}

async function main() {
  const { url, planPath, allowDrag, discover } = readArguments(process.argv.slice(2));
  const input: unknown = planPath === "-" ? {} : JSON.parse(readFileSync(planPath, "utf8"));
  const plan = parsePlan(input, discover);
  const discoveryOptions = discover ? parseDiscovery(input) : undefined;

  const playwrightDir = resolve(process.env.PW_DIR || process.cwd());
  const require = createRequire(join(playwrightDir, "package.json"));
  const { chromium }: typeof import("playwright") = require("playwright");

  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  let checks: PointResult[];
  let discovery: Awaited<ReturnType<typeof discoverChecks>> | undefined;

  try {
    const page = await browser.newPage({ viewport: plan.viewport });
    page.setDefaultTimeout(5_000);

    await page.goto(url, { waitUntil: "load" });

    if (discoveryOptions) discovery = await discoverChecks(page, discoveryOptions);

    checks = await measureChecks(page, {
      ...plan,
      checks: [...plan.checks, ...(discovery?.checks ?? [])],
    }, allowDrag);
  } finally {
    await browser.close();
  }

  console.log(JSON.stringify({
    url, viewport: plan.viewport, checks,
    ...(discovery && {
      discovery: {
        controls: discovery.controls,
        truncated: discovery.truncated,
        plan: { viewport: plan.viewport, checks: discovery.checks },
      },
    }),
  }, null, 2));

  if (!checks.length || discovery?.truncated || checks.some(hasFailed)) {
    process.exitCode = 1;
  }
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  });
}
