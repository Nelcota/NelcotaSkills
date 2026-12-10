import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Browser, Page } from "playwright";
import type { CaptureHooks, Shot } from "./capture.mts";
import type { DiscoveryProgress, DiscoveryReport, ScreenOrigin } from "./coverage.mts";
import { buildDiscoveryReport, meetsCaptureExpectation } from "./coverage.mts";
import { discoveryBasePath, inApplication, screenKey, screenUrl, sitemapScreens } from "./discovery.mts";
import { generatedRoutes } from "./generated-routes.mts";
import { screenSlug } from "./plan.mts";
import type { Plan, Screen } from "./plan.mts";
import { createRouteMatcher } from "./route-patterns.mts";
import { runtimeRoutes } from "./runtime-routes.mts";
import { sourceRoutes } from "./source-routes.mts";

type ScreenQueue = {
  hasPending: () => boolean;
  take: () => Screen | undefined;
  origins: (shot: Shot) => ScreenOrigin[];
  hooks?: CaptureHooks;
  report?: (shots: Shot[]) => DiscoveryReport;
};

type ProjectRoot = { path: string; explicitlySet: boolean };

type DiscoverySources = {
  source: ReturnType<typeof sourceRoutes>;
  generated: ReturnType<typeof generatedRoutes>;
  matcher: ReturnType<typeof createRouteMatcher>;
  reportSource: boolean;
};

export function readDiscoverySources(
  plan: Plan,
  base: URL,
  projectRoot: ProjectRoot,
): DiscoverySources | undefined {
  if (!plan.discover || base.protocol === "file:") return;

  const source = sourceRoutes(projectRoot.path);
  const framework = source.frameworks.length === 1 ? source.frameworks[0] : undefined;
  const matcher = createRouteMatcher(source.paths, source.parameterized, framework);

  return {
    source,
    generated: generatedRoutes(projectRoot.path, source, matcher.matches),
    matcher,
    reportSource: source.frameworks.length > 0 || projectRoot.explicitlySet,
  };
}

function capturedPaths(shots: Shot[], base: URL, basePath: string): string[] {
  return shots.flatMap((shot) => {
    if (!meetsCaptureExpectation(shot) || shot.httpStatus == null || shot.httpStatus >= 400) return [];
    const destination = new URL(shot.finalUrl ?? shot.url);
    return destination.origin === base.origin && inApplication(destination.pathname, basePath)
      ? [destination.pathname.slice(basePath.length) || "/"]
      : [];
  });
}

function createScreenQueue(
  plan: Plan,
  discoverUrl: (value: string) => URL | undefined,
) {
  const screens = [...plan.screens];
  const explicit = new Map(screens.map((screen) => [screen.label, screen]));
  const discoveredOrigins = new Map<string, Set<ScreenOrigin>>();
  let next = 0;
  let added = 0;
  let limitReached = false;

  function origins(shot: Shot): ScreenOrigin[] {
    const planned = explicit.get(shot.screen);
    if (planned?.click) return ["plan"];

    const url = discoverUrl(shot.url);
    const found = url && discoveredOrigins.get(screenKey(url));
    return [...(planned ? ["plan"] as const : []), ...(found ?? [])];
  }

  const usedSlugs = new Set(screens.map(({ label }) => screenSlug(label)));

  for (const screen of plan.discover ? screens : []) {
    if (screen.click) continue;

    const url = discoverUrl(screen.path);
    if (url) discoveredOrigins.set(screenKey(url), new Set());
  }

  function add(location: string, origin: ScreenOrigin): boolean {
    const url = discoverUrl(location);
    if (!url) return false;

    const previousOrigins = discoveredOrigins.get(screenKey(url));
    if (previousOrigins) {
      previousOrigins.add(origin);
      return false;
    }

    if (added >= plan.maxDiscoveredScreens) {
      limitReached = true;
      return false;
    }

    discoveredOrigins.set(screenKey(url), new Set([origin]));

    const name = `Route ${url.pathname}${url.search}${url.hash}`;
    let label = name;

    for (let copy = 2; usedSlugs.has(screenSlug(label)); copy++) {
      label = `${name} (${copy})`;
    }

    usedSlugs.add(screenSlug(label));
    screens.push({ label, path: url.href });
    added++;

    return true;
  }

  const pending = {
    hasPending: () => next < screens.length,
    take: () => next < screens.length ? screens[next++] : undefined,
    origins,
  };
  return { pending, add, counts: () => ({ added, limitReached }) };
}

// Chromium renders a file: directory as a listing, so discovery starts at its index.html.
function discoveryEntry(base: URL, basePath: string): string {
  if (base.protocol !== "file:") return inApplication(base.pathname, basePath) ? base.href : `${basePath}/`;
  if (!base.pathname.endsWith("/")) return base.href;

  const index = new URL("index.html", base);
  if (!existsSync(fileURLToPath(index))) {
    throw new Error(`Point the file URL at an HTML file or a directory with index.html: ${base.href}`);
  }
  return index.href;
}

export async function prepareScreens(
  browser: Browser,
  plan: Plan,
  base: URL,
  sources: DiscoverySources | undefined,
): Promise<ScreenQueue> {
  const basePath = discoveryBasePath(base, plan.basePath);
  const discoverUrl = (value: string) => screenUrl(value, base, basePath, plan.ignoreQueryParams);
  const { pending, add, counts } = createScreenQueue(plan, discoverUrl);
  if (!plan.discover) return pending;

  const discovery: DiscoveryProgress = { warnings: [] };

  async function onLinks(page: Page): Promise<void> {
    if (!discoverUrl(page.url())) return;

    const links = await page
      .locator("a[href]:not([download]), area[href]")
      .evaluateAll((elements) =>
        elements.flatMap((element) => {
          if (element instanceof HTMLAnchorElement || element instanceof HTMLAreaElement) {
            return [element.href];
          }

          return [];
        }),
      );

    for (const link of links) {
      add(link, "link");
    }
  }

  add(discoveryEntry(base, basePath), "entry");

  for (const screen of plan.screens) {
    if (screen.click) add(screen.path, "plan");
  }

  await sitemapScreens(browser, plan.context, base, basePath, (url) => add(url, "sitemap"), discovery.warnings);

  if (sources?.reportSource) {
    const { source, generated } = sources;
    const beforeSource = counts().added;

    for (const path of source.paths) {
      add(`${basePath}${path}`, "source");
    }

    const beforeGenerated = counts().added;

    for (const path of generated.paths) {
      add(`${basePath}${path}`, "build");
    }

    discovery.warnings.push(...generated.warnings);
    const afterGenerated = counts().added;
    discovery.source = {
      frameworks: source.frameworks,
      added: afterGenerated - beforeSource,
      parameterized: source.parameterized,
      generated: afterGenerated - beforeGenerated,
      runtime: 0,
    };
  }

  const patterns = sources?.source.parameterized ?? [];
  const runtime =
    sources && patterns.length
      ? runtimeRoutes(base, patterns, sources.matcher.matches, (url, origin) => {
          if (add(url, origin) && discovery.source) discovery.source.runtime++;
        }, basePath)
      : undefined;

  const indexWarning = await runtime?.index(browser, plan.context);

  if (indexWarning) discovery.warnings.push(indexWarning);

  function report(shots: Shot[]): DiscoveryReport {
    const routes = discovery.source && sources?.matcher.coverage(capturedPaths(shots, base, basePath));
    return buildDiscoveryReport(discovery, counts(), runtime?.limited ?? false, basePath, routes);
  }

  return { ...pending, hooks: { onLinks, observeRuntime: runtime?.observe }, report };
}
