import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import type { Browser, BrowserContextOptions, Page } from "playwright";
import { screenUrl, sitemapScreens } from "./discovery.mts";
import { generatedRoutes } from "./generated-routes.mts";
import { runtimeRoutes } from "./runtime-routes.mts";
import { sourceRoutes } from "./source-routes.mts";

type Size = [number, number];
type Screen = {
  label: string;
  path: string;
  click?: string | undefined;
  waitFor?: string | undefined;
  fullPage?: boolean | undefined;
  expectStatus?: number | undefined;
};
export type SheetPlan = {
  viewports?: Record<string, Size>;
  screens?: Screen[];
  discover?: boolean;
  maxDiscoveredScreens?: number;
  storageState?: string;
  locale?: string;
  colorScheme?: "light" | "dark";
  rowsPerSheet?: number;
};
type Plan = {
  viewports: [string, Size][];
  screens: Screen[];
  context: BrowserContextOptions;
  rowsPerSheet: number;
  discover: boolean;
  maxDiscoveredScreens: number;
};
type Overflow = { width: number; scrollWidth: number; offenders: string[] };
export type Shot = {
  screen: string;
  viewport: string;
  url: string;
  finalUrl?: string;
  file: string | null;
  status: "ok" | "issues" | "skipped" | "failed";
  httpStatus?: number | null;
  overflow?: Overflow;
  issues: string[];
};
type DiscoveryReport = {
  added: number;
  limitReached: boolean;
  warnings: string[];
  source?: {
    frameworks: string[];
    added: number;
    parameterized: string[];
    generated: number;
    runtime: number;
    unresolved: string[];
  };
};
export type SheetReport = {
  baseUrl: string;
  outDir: string;
  sheets: string[];
  shots: Shot[];
  discovery?: DiscoveryReport;
};

const DEFAULT_VIEWPORTS: Record<string, Size> = {
  mobile: [390, 844],
  tablet: [768, 1024],
  desktop: [1440, 900],
};
// Every viewport is drawn at this height on the sheet, so their proportions stay comparable.
const SHEET_ROW_HEIGHT = 400;
const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
const isOptionalText = (value: unknown): value is string | undefined =>
  value === undefined || isText(value);
const isIntegerIn = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
const isSize = (value: unknown): value is Size =>
  Array.isArray(value) && value.length === 2 && value.every((side) => isIntegerIn(side, 200, 4000));
const slug = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w]+/g, "-")
    .replace(/^-|-$/g, "");
const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (char) => ESCAPES[char] ?? char);
const errorText = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).split("\n")[0] ?? "";

function parseScreen(screen: unknown, index: number): Screen {
  if (
    !isRecord(screen) ||
    !isText(screen.label) ||
    typeof screen.path !== "string" ||
    !isOptionalText(screen.click) ||
    !isOptionalText(screen.waitFor) ||
    (screen.fullPage !== undefined && typeof screen.fullPage !== "boolean") ||
    (screen.expectStatus !== undefined && !isIntegerIn(screen.expectStatus, 100, 599))
  ) {
    throw new Error(
      `Invalid label, path, click, waitFor, fullPage or expectStatus in screen ${index + 1}`,
    );
  }
  const { label, path, click, waitFor, fullPage, expectStatus } = screen;
  return { label, path, click, waitFor, fullPage, expectStatus };
}

function parsePlan(value: unknown): Plan {
  if (!isRecord(value)) throw new Error("Plan must be an object");

  const {
    screens = [],
    viewports = DEFAULT_VIEWPORTS,
    storageState,
    locale,
    colorScheme,
    rowsPerSheet = 5,
    discover,
    maxDiscoveredScreens = 100,
  } = value;

  if (!isRecord(viewports)) throw new Error("viewports must map names to [width, height]");
  const sizes = Object.entries(viewports).filter((entry): entry is [string, Size] =>
    isSize(entry[1]),
  );
  if (!sizes.length || sizes.length !== Object.keys(viewports).length) {
    throw new Error("Each viewport needs [width, height] between 200 and 4000 CSS pixels");
  }

  if (!Array.isArray(screens)) throw new Error("screens must be an array");
  if (discover !== undefined && typeof discover !== "boolean")
    throw new Error("discover must be a boolean");
  if (!isIntegerIn(maxDiscoveredScreens, 1, 1_000))
    throw new Error("maxDiscoveredScreens must be from 1 to 1000");
  const discoveryEnabled = discover ?? screens.length === 0;
  if (!screens.length && !discoveryEnabled)
    throw new Error("Plan needs at least one screen or discovery");

  if (
    !isOptionalText(storageState) ||
    !isOptionalText(locale) ||
    (colorScheme !== undefined && colorScheme !== "light" && colorScheme !== "dark")
  ) {
    throw new Error("Invalid storageState, locale or colorScheme");
  }
  if (!isIntegerIn(rowsPerSheet, 1, 20))
    throw new Error("rowsPerSheet must be an integer from 1 to 20");

  const inputScreens: unknown[] = screens;
  const parsed = inputScreens.map(parseScreen);
  const slugs = parsed.map(({ label }) => slug(label));
  const repeated = parsed.find((_, index) => slugs.indexOf(slugs[index] ?? "") !== index);
  if (repeated) throw new Error(`Two screens share the label "${repeated.label}"`);

  return {
    viewports: sizes,
    screens: parsed,
    rowsPerSheet,
    discover: discoveryEnabled,
    maxDiscoveredScreens,
    context: {
      reducedMotion: "reduce",
      ...(storageState === undefined ? {} : { storageState: resolve(storageState) }),
      ...(locale === undefined ? {} : { locale }),
      ...(colorScheme === undefined ? {} : { colorScheme }),
    },
  };
}

async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  // A page that polls never reaches network idle; after the timeout the screenshot goes ahead.
  await page.waitForLoadState("networkidle", { timeout: 3_000 }).catch(() => undefined);
}

// Runs in Chromium, so it must not close over Node-side values.
// Offenders are the innermost elements that cross the right edge of the page.
function measureOverflow(): Overflow {
  const width = document.documentElement.clientWidth;
  const scrollWidth = document.documentElement.scrollWidth;
  if (scrollWidth <= width + 1) return { width, scrollWidth, offenders: [] };

  const crossing = [...document.body.querySelectorAll("*")].filter((element) => {
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.right > width + 1 && getComputedStyle(element).position !== "fixed";
  });
  const innermost = crossing.filter(
    (element) => !crossing.some((other) => other !== element && element.contains(other)),
  );
  const describe = (element: Element) => {
    const classes = [...element.classList]
      .slice(0, 2)
      .map((name) => `.${name}`)
      .join("");
    return `${element.localName}${element.id ? `#${element.id}` : ""}${classes}`;
  };
  return { width, scrollWidth, offenders: innermost.slice(0, 3).map(describe) };
}

function collectIssues(
  httpStatus: number | null,
  screen: Screen,
  overflow: Overflow,
  pageErrors: string[],
) {
  const expected = screen.expectStatus ?? 200;
  const wrongStatus =
    httpStatus !== null &&
    httpStatus !== expected &&
    (httpStatus >= 400 || screen.expectStatus !== undefined);
  const statusIssues = wrongStatus ? [`HTTP ${httpStatus}, expected ${expected}`] : [];

  const where = overflow.offenders.join(", ") || "no single element";
  const overflowIssues =
    overflow.scrollWidth > overflow.width + 1
      ? [
          `Horizontal overflow: ${overflow.scrollWidth}px of content in ${overflow.width}px (${where})`,
        ]
      : [];
  return [...statusIssues, ...overflowIssues, ...pageErrors];
}

async function capture(
  browser: Browser,
  plan: Plan,
  screen: Screen,
  url: string,
  viewport: [string, Size],
  file: string,
  allowActions: boolean,
  onLinks?: (page: Page) => Promise<void>,
  observeRuntime?: (page: Page) => () => Promise<void>,
): Promise<Shot> {
  const [name, [width, height]] = viewport;
  const shot = { screen: screen.label, viewport: name, url };

  if (screen.click && !allowActions) {
    return {
      ...shot,
      file: null,
      status: "skipped",
      issues: [`Clicking ${screen.click} needs --allow-actions`],
    };
  }

  const context = await browser.newContext({ ...plan.context, viewport: { width, height } });
  const pageErrors: string[] = [];

  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    const collectRuntime = observeRuntime?.(page);

    page.on("console", (message) => {
      if (message.type() !== "error") return;
      // Chromium logs the document's own error status; the status check already covers it.
      const isDocumentStatus =
        message.location().url === url && message.text().startsWith("Failed to load resource");
      if (!isDocumentStatus) pageErrors.push(`Console error: ${message.text().slice(0, 200)}`);
    });
    page.on("pageerror", (error) =>
      pageErrors.push(`Page error: ${errorText(error).slice(0, 200)}`),
    );

    const response = await page.goto(url, { waitUntil: "load" });
    await settle(page);
    if (screen.click) {
      await page.locator(screen.click).click();
      await settle(page);
    }
    if (screen.waitFor) await page.locator(screen.waitFor).waitFor();

    const finalUrl = page.url();
    if (!response || response.ok()) await onLinks?.(page);
    const overflow = await page.evaluate(measureOverflow);
    await page.screenshot({
      path: file,
      fullPage: screen.fullPage ?? false,
      animations: "disabled",
      caret: "hide",
    });
    if (!response || response.ok()) await collectRuntime?.();

    const httpStatus = response?.status() ?? null;
    const issues = collectIssues(httpStatus, screen, overflow, pageErrors);
    return {
      ...shot,
      ...(finalUrl !== url && { finalUrl }),
      file,
      status: issues.length ? "issues" : "ok",
      httpStatus,
      overflow,
      issues,
    };
  } catch (error) {
    return { ...shot, file: null, status: "failed", issues: [errorText(error), ...pageErrors] };
  } finally {
    await context.close();
  }
}

const shownWidth = ([width, height]: Size) => Math.round((width * SHEET_ROW_HEIGHT) / height);

function renderFigure(shot: Shot, size: Size) {
  const [width, height] = size;
  const flagged = shot.issues.length ? ` · <b>${shot.issues.length} issue(s)</b>` : "";
  const caption = `${escapeHtml(shot.viewport)} · ${width}×${height}${flagged}`;
  const body = shot.file
    ? `<img src="${encodeURIComponent(basename(shot.file))}" style="width:${shownWidth(size)}px">`
    : `<div class="empty" style="width:${shownWidth(size)}px;height:${SHEET_ROW_HEIGHT}px">${shot.status}</div>`;
  return `<figure>${body}<figcaption>${caption}</figcaption></figure>`;
}

function renderSheet(title: string, rows: Shot[][], plan: Plan) {
  const sizes = new Map(plan.viewports);
  const sections = rows.map((shots) => {
    const figures = shots
      .map((shot) => renderFigure(shot, sizes.get(shot.viewport) ?? [1, 1]))
      .join("");
    return `<section><h2>${escapeHtml(shots[0]?.screen ?? "")}</h2><div class="row">${figures}</div></section>`;
  });
  return `<!doctype html><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>
body{margin:0;padding:32px;background:#e9e9e6;color:#111;font:14px system-ui,sans-serif}
h1{margin:0 0 24px;font-size:22px}section{margin-bottom:28px}h2{margin:0 0 10px;font-size:15px}
.row{display:flex;gap:16px;align-items:flex-start}figure{margin:0}
img,.empty{display:block;border-radius:8px;box-shadow:0 2px 10px rgb(0 0 0/.18);background:#fff}
.empty{display:grid;place-items:center;color:#777}figcaption{margin-top:6px;color:#555;font-size:12px}
b{color:#c62828}
</style><h1>${escapeHtml(title)}</h1>${sections.join("")}`;
}

async function buildSheets(browser: Browser, plan: Plan, shots: Shot[], outDir: string) {
  const rows = shots.reduce<Map<string, Shot[]>>((byScreen, shot) => {
    const row = byScreen.get(shot.screen);
    if (row) row.push(shot);
    else byScreen.set(shot.screen, [shot]);
    return byScreen;
  }, new Map());
  const sheetRows = [...rows.values()];
  const rowWidth = plan.viewports.reduce((sum, [, size]) => sum + shownWidth(size) + 16, 0);
  const total = Math.ceil(sheetRows.length / plan.rowsPerSheet);

  const page = await browser.newPage({ viewport: { width: rowWidth + 64, height: 800 } });
  const sheets: string[] = [];

  try {
    for (let index = 0; index < total; index++) {
      const chunk = sheetRows.slice(index * plan.rowsPerSheet, (index + 1) * plan.rowsPerSheet);
      const htmlFile = join(outDir, `sheet-${index + 1}.html`);
      const pngFile = join(outDir, `sheet-${index + 1}.png`);

      writeFileSync(htmlFile, renderSheet(`Screens ${index + 1}/${total}`, chunk, plan));
      await page.goto(pathToFileURL(htmlFile).href, { waitUntil: "load" });
      await page.screenshot({ path: pngFile, fullPage: true });
      sheets.push(pngFile);
    }
  } finally {
    await page.close();
  }

  return sheets;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { "allow-actions": { type: "boolean" }, "project-root": { type: "string" } },
  });
  const [base, planFile, outArg] = positionals;
  if (positionals.length !== 3 || !base || !planFile || !outArg) {
    throw new Error(
      "usage: node sheet.mts <base-url> <plan.json or -> <out-dir> [--allow-actions] [--project-root <dir>]",
    );
  }

  const outDir = resolve(outArg);
  const allowActions = values["allow-actions"] ?? false;
  const plan = parsePlan(planFile === "-" ? {} : JSON.parse(readFileSync(planFile, "utf8")));
  const start = new URL(base);
  if (!["http:", "https:", "file:"].includes(start.protocol))
    throw new Error("Use an HTTP, HTTPS or file URL");

  const projectRoot = resolve(values["project-root"] ?? process.cwd());
  if (!statSync(projectRoot, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`Project root is not a directory: ${projectRoot}`);
  }
  const source =
    plan.discover && start.protocol !== "file:" ? sourceRoutes(projectRoot) : undefined;
  const generated = source && generatedRoutes(projectRoot, source);

  mkdirSync(outDir, { recursive: true });
  const require = createRequire(join(resolve(process.env.PW_DIR || process.cwd()), "package.json"));
  const { chromium }: typeof import("playwright") = require("playwright");
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});

  try {
    const discovery: DiscoveryReport = { added: 0, limitReached: false, warnings: [] };
    const known = new Set<string>();
    const usedSlugs = new Set(plan.screens.map((screen) => slug(screen.label)));

    for (const screen of plan.screens) {
      if (screen.click) continue;
      const url = screenUrl(screen.path, start);
      if (url) known.add(url.href);
    }

    const add = (location: string) => {
      const url = screenUrl(location, start);
      if (!url || known.has(url.href)) return;
      known.add(url.href);
      if (discovery.added >= plan.maxDiscoveredScreens) {
        discovery.limitReached = true;
        return;
      }
      const name = `Route ${url.pathname}${url.search}${url.hash}`;
      let label = name;
      for (let copy = 2; usedSlugs.has(slug(label)); copy++) label = `${name} (${copy})`;
      usedSlugs.add(slug(label));
      plan.screens.push({ label, path: url.href });
      discovery.added++;
    };

    const runtime =
      source?.parameterized.length && generated
        ? runtimeRoutes(start, source.parameterized, generated.matches, (url) => {
            const before = discovery.added;
            add(url);
            if (discovery.source) discovery.source.runtime += discovery.added - before;
          })
        : undefined;

    const onLinks = async (page: Page) => {
      if (!screenUrl(page.url(), start)) return;
      const links = await page
        .locator("a[href]:not([download]), area[href]")
        .evaluateAll((elements) =>
          elements.flatMap((element) =>
            element instanceof HTMLAnchorElement || element instanceof HTMLAreaElement
              ? [element.href]
              : [],
          ),
        );
      for (const link of links) add(link);
    };

    if (plan.discover) {
      add(start.href);
      for (const screen of [...plan.screens]) add(screen.path);
      await sitemapScreens(browser, plan.context, start, add, discovery.warnings);

      if (
        source &&
        generated &&
        (source.frameworks.length || values["project-root"] !== undefined)
      ) {
        const before = discovery.added;
        for (const path of source.paths) add(path);
        const beforeGenerated = discovery.added;
        for (const path of generated.paths) add(path);
        discovery.warnings.push(...generated.warnings);
        discovery.source = {
          frameworks: source.frameworks,
          added: discovery.added - before,
          parameterized: source.parameterized,
          generated: discovery.added - beforeGenerated,
          runtime: 0,
          unresolved: [],
        };
      }
      await runtime?.index(browser, plan.context);
    }
    if (!plan.screens.length) throw new Error("Discovery found no screen URLs");

    const shots: Shot[] = [];
    const usedFiles = new Set<string>();

    for (const screen of plan.screens) {
      for (const viewport of plan.viewports) {
        const stem = `${slug(screen.label)}-${slug(viewport[0])}`;
        let filename = `${stem}.png`;

        for (
          let suffix = 2;
          usedFiles.has(filename) || /^sheet-\d+\.png$/.test(filename);
          suffix++
        ) {
          filename = `${stem}-${suffix}.png`;
        }

        usedFiles.add(filename);
        shots.push(
          await capture(
            browser,
            plan,
            screen,
            new URL(screen.path, start).href,
            viewport,
            join(outDir, filename),
            allowActions,
            plan.discover ? onLinks : undefined,
            runtime?.observe,
          ),
        );
      }
    }

    if (runtime?.limited) {
      discovery.warnings.push(
        "Runtime discovery skipped JSON responses at its response count or size limit.",
      );
    }

    if (discovery.source && generated) {
      const captured = shots.flatMap(({ file, httpStatus, finalUrl, url }) => {
        if (!file || httpStatus == null || httpStatus >= 400) return [];
        const destination = new URL(finalUrl ?? url);
        return destination.origin === start.origin ? [destination.pathname] : [];
      });
      discovery.source.unresolved = generated.unmatched(captured);
    }

    const sheets = await buildSheets(browser, plan, shots, outDir);
    const report: SheetReport = {
      baseUrl: base,
      outDir,
      sheets,
      shots,
      ...(plan.discover && { discovery }),
    };
    console.log(JSON.stringify(report, null, 2));

    if (
      discovery.limitReached ||
      discovery.warnings.length ||
      shots.some(({ status }) => status === "issues" || status === "failed")
    )
      process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  console.error(errorText(error));
  process.exitCode = 2;
});
