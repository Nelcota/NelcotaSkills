import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { countMenuMatches, discoverChecks } from "./discovery.mts";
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
    options: {
      "allow-drag": { type: "boolean" },
      discover: { type: "boolean" },
      strict: { type: "boolean" },
    },
  });
  const [url, planPath] = positionals;

  if (!url || !planPath || positionals.length !== 2 || (planPath === "-" && !values.discover)) {
    throw new Error(
      "usage: node audit.mts <url> <plan.json or -> [--discover] [--allow-drag] [--strict]",
    );
  }

  return {
    url,
    planPath,
    allowDrag: values["allow-drag"] ?? false,
    discover: values.discover,
    strict: values.strict,
  };
}

async function openMenu(page: Page, { open }: MenuPlan): Promise<void> {
  for (const step of open) {
    const trigger = page.locator(step.selector);
    if (step.action === "click") {
      await trigger.click();
      continue;
    }
    await trigger.hover();
  }
}

type Discovery = Awaited<ReturnType<typeof discoverChecks>>;

function sampleCoverage(items: PointResult[], discovery?: Discovery) {
  const itemSamples = items.length;
  let matchedSamples = 0;
  let mismatchedSamples = 0;
  let observedSamples = 0;
  for (const { hover } of items) {
    if (hover?.status === "match") matchedSamples++;
    if (hover?.status === "mismatch") mismatchedSamples++;
    if (hover?.status === "observed") observedSamples++;
  }
  const measuredSamples = matchedSamples + mismatchedSamples + observedSamples;
  const unmeasuredSamples = itemSamples - measuredSamples;
  const { declaredItems, renderedSetItems, unknownItemCount, truncated, issues } = discovery ?? {};
  const incompleteSet =
    unknownItemCount || (declaredItems !== undefined && (renderedSetItems ?? 0) < declaredItems);
  const status =
    measuredSamples === 0
      ? "unmeasured"
      : truncated || incompleteSet || issues?.length || unmeasuredSamples > 0
        ? "partial"
        : "sampled";
  return {
    status,
    itemSamples,
    measuredSamples,
    matchedSamples,
    mismatchedSamples,
    observedSamples,
    unmeasuredSamples,
    ...(declaredItems !== undefined && { declaredItems, renderedSetItems }),
    ...(unknownItemCount && { unknownItemCount }),
  };
}

async function measureDiscovered(
  page: Page,
  discovery: Discovery,
  viewport: CursorPlan["viewport"],
  allowDrag: boolean,
) {
  try {
    return await measureChecks(
      page,
      { viewport, checks: discovery.checks },
      allowDrag,
      discovery.snapshot,
    );
  } finally {
    await discovery.snapshot.dispose();
  }
}

async function measureMenu(
  page: Page,
  menu: MenuPlan,
  viewport: CursorPlan["viewport"],
  options: DiscoveryOptions,
  allowDrag: boolean,
  menuSelectors: string[],
) {
  const { selector } = menu;
  try {
    await openMenu(page, menu);

    const discovery = await discoverChecks(page, options, menu, menuSelectors);
    const { controls, truncated, issues } = discovery;
    const items = await measureDiscovered(page, discovery, viewport, allowDrag);
    const planned = await measureChecks(page, { viewport, checks: menu.checks }, allowDrag);
    const coverage = sampleCoverage(items, discovery);
    return {
      selector,
      controls,
      truncated,
      coverage,
      checks: [...planned, ...items],
      ...(issues.length && { error: issues.join("; ") }),
    };
  } catch (error) {
    const coverage = sampleCoverage([]);
    const message = error instanceof Error ? error.message : String(error);
    return {
      selector,
      coverage,
      checks: [],
      error: `${message}${await describeMatches(page, menu)}`,
    };
  }
}

// Discovery waits for exactly one visible menu container and readiness marker.
// The counts use the discovery query, which matches each selector inside one document or shadow root.
async function describeMatches(page: Page, menu: MenuPlan): Promise<string> {
  try {
    const { selector, ready } = await countMenuMatches(page, menu);
    const counts = [`selector matched ${selector}`];
    if (ready !== undefined) counts.push(`ready matched ${ready}`);
    return ` (${counts.join(", ")}; each needs exactly one visible element)`;
  } catch {
    return "";
  }
}

async function main() {
  const { url, planPath, allowDrag, discover, strict } = readArguments(process.argv.slice(2));
  // Windows PowerShell 5.1 saves UTF-8 files with a byte order mark, which JSON.parse rejects.
  const input: unknown =
    planPath === "-" ? {} : JSON.parse(readFileSync(planPath, "utf8").replace(/^\uFEFF/, ""));
  const plan = parsePlan(input, discover);
  const discoveryOptions = parseDiscovery(input);

  const playwrightDir = resolve(process.env.PW_DIR || process.cwd());
  const require = createRequire(join(playwrightDir, "package.json"));
  const { chromium }: typeof import("playwright") = require("playwright");

  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  let checks: PointResult[];
  let discovery: Discovery | undefined;
  let discoveredChecks: PointResult[] = [];
  const menus: Awaited<ReturnType<typeof measureMenu>>[] = [];

  try {
    const page = await browser.newPage({ viewport: plan.viewport });
    page.setDefaultTimeout(plan.timeout ?? 5_000);

    await page.goto(url, { waitUntil: "load" });

    // Discovered samples are measured before planned checks, whose drags can change the page.
    if (discover) {
      discovery = await discoverChecks(page, discoveryOptions);
      discoveredChecks = await measureDiscovered(page, discovery, plan.viewport, allowDrag);
    }

    checks = await measureChecks(page, plan, allowDrag);

    if (plan.menus) {
      const menuSelectors = plan.menus.map(({ selector }) => selector);
      for (const menu of plan.menus) {
        // A URL that differs from the current one only by its fragment would not load a new document.
        await page.goto("about:blank");
        await page.goto(url, { waitUntil: "load" });
        menus.push(
          await measureMenu(page, menu, plan.viewport, discoveryOptions, allowDrag, menuSelectors),
        );
      }
    }
  } finally {
    await browser.close();
  }

  const discoveryCoverage = discovery && sampleCoverage(discoveredChecks, discovery);
  const allViewportChecks = [...checks, ...discoveredChecks];
  console.log(
    JSON.stringify(
      {
        url,
        viewport: plan.viewport,
        checks: allViewportChecks,
        ...(menus.length && { menus }),
        ...(discovery && {
          discovery: {
            controls: discovery.controls,
            truncated: discovery.truncated,
            coverage: discoveryCoverage,
            plan: { viewport: plan.viewport, checks: discovery.checks },
          },
        }),
      },
      null,
      2,
    ),
  );

  const allChecks = [...allViewportChecks, ...menus.flatMap((menu) => menu.checks)];
  const skippedDrag = strict && allChecks.some(({ drag }) => drag?.status === "skipped");
  const incompleteMenu = menus.some((menu) => menu.coverage.status !== "sampled");
  const incompleteDiscovery = strict && discoveryCoverage && discoveryCoverage.status !== "sampled";
  if (
    !allChecks.length ||
    discovery?.truncated ||
    incompleteDiscovery ||
    incompleteMenu ||
    allChecks.some(hasFailed) ||
    skippedDrag
  ) {
    process.exitCode = 1;
  }
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  });
}
