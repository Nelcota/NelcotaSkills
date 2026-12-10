import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { discoverChecks } from "./discovery.mts";
import { hasFailed, measureChecks } from "./measurement.mts";
import type { PointResult } from "./measurement.mts";
import { parseDiscovery, parsePlan } from "./plan.mts";
import type { Page } from "playwright";
import type { CursorPlan, DiscoveryOptions, MenuPlan } from "./plan.mts";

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

async function measureMenu(
  page: Page,
  menu: MenuPlan,
  viewport: CursorPlan["viewport"],
  options: DiscoveryOptions,
  allowDrag: boolean,
) {
  const { selector } = menu;
  try {
    for (const step of menu.open) {
      const trigger = page.locator(step.selector);
      if (step.action === "click") await trigger.click();
      else await trigger.hover();
    }

    const container = page.locator(selector);
    await container.waitFor({ state: "visible" });
    if (menu.ready) await page.locator(menu.ready).waitFor({ state: "visible" });
    await container.and(page.locator(':not([aria-busy="true"])')).waitFor({ state: "visible" });

    const { controls, truncated, checks: discovered } = await discoverChecks(page, options, menu);
    const items = await measureChecks(page, { viewport, checks: discovered }, allowDrag);
    const planned = await measureChecks(page, { viewport, checks: menu.checks }, allowDrag);
    const measuredSamples = items.filter(({ hover }) => hover && hover.status !== "unmeasured").length;
    const coverage = {
      status: measuredSamples === 0 ? "unmeasured" :
        truncated || measuredSamples < items.length ? "partial" : "sampled",
      measuredSamples,
      itemSamples: items.length,
    };
    return { selector, controls, truncated, coverage, checks: [...planned, ...items] };
  } catch (error) {
    const coverage = { status: "unmeasured", measuredSamples: 0, itemSamples: 0 };
    return { selector, coverage, checks: [], error: error instanceof Error ? error.message : String(error) };
  }
}

async function main() {
  const { url, planPath, allowDrag, discover } = readArguments(process.argv.slice(2));
  const input: unknown = planPath === "-" ? {} : JSON.parse(readFileSync(planPath, "utf8"));
  const plan = parsePlan(input, discover);
  const discoveryOptions = discover || plan.menus ? parseDiscovery(input) : undefined;

  const playwrightDir = resolve(process.env.PW_DIR || process.cwd());
  const require = createRequire(join(playwrightDir, "package.json"));
  const { chromium }: typeof import("playwright") = require("playwright");

  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  let checks: PointResult[];
  let discovery: Awaited<ReturnType<typeof discoverChecks>> | undefined;
  const menus: Awaited<ReturnType<typeof measureMenu>>[] = [];

  try {
    const page = await browser.newPage({ viewport: plan.viewport });
    page.setDefaultTimeout(5_000);

    await page.goto(url, { waitUntil: "load" });

    if (discover && discoveryOptions) discovery = await discoverChecks(page, discoveryOptions);

    checks = await measureChecks(page, {
      ...plan,
      checks: [...plan.checks, ...(discovery?.checks ?? [])],
    }, allowDrag);

    if (discoveryOptions) {
      for (const menu of plan.menus ?? []) {
        await page.goto(url, { waitUntil: "load" });
        menus.push(await measureMenu(page, menu, plan.viewport, discoveryOptions, allowDrag));
      }
    }
  } finally {
    await browser.close();
  }

  console.log(JSON.stringify({
    url, viewport: plan.viewport, checks,
    ...(menus.length && { menus }),
    ...(discovery && {
      discovery: {
        controls: discovery.controls,
        truncated: discovery.truncated,
        plan: { viewport: plan.viewport, checks: discovery.checks },
      },
    }),
  }, null, 2));

  const allChecks = [...checks, ...menus.flatMap((menu) => menu.checks)];
  const incompleteMenu = menus.some((menu) => menu.coverage.status !== "sampled");
  if (!allChecks.length || discovery?.truncated || incompleteMenu || allChecks.some(hasFailed)) {
    process.exitCode = 1;
  }
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  });
}
