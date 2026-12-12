import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Browser, Page } from "playwright";
import type { CaptureHooks, Shot } from "./capture.mts";
import type { DiscoveryProgress, DiscoveryReport, ScreenOrigin } from "./coverage.mts";
import { buildDiscoveryReport, meetsCaptureExpectation } from "./coverage.mts";
import {
  discoveryBasePath,
  inApplication,
  screenKey,
  screenTarget,
  screenUrl,
  sitemapScreens,
} from "./discovery.mts";
import { generatedRoutes } from "./generated-routes.mts";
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
    if (!meetsCaptureExpectation(shot) || shot.httpStatus == null || shot.httpStatus >= 400)
      return [];
    const destination = new URL(shot.finalUrl ?? shot.url);
    return destination.origin === base.origin && inApplication(destination.pathname, basePath)
      ? [destination.pathname.slice(basePath.length) || "/"]
      : [];
  });
}

function decodedPath(text: string): string {
  try {
    return decodeURI(text);
  } catch {
    return text;
  }
}

// Labels a discovered URL by its readable path, relative to the starting directory for file: URLs.
function routeLabel(url: URL, base: URL): string {
  const directory = new URL(".", base).pathname;
  const path = url.protocol === "file:" ? url.pathname.slice(directory.length - 1) : url.pathname;
  return `Route ${decodedPath(`${path}${url.search}${url.hash}`)}`;
}

function createScreenQueue(
  plan: Plan,
  base: URL,
  discoverTarget: (value: string) => ReturnType<typeof screenTarget>,
) {
  const screens = [...plan.screens];
  const explicit = new Map(screens.map((screen) => [screen.label, screen]));
  const discoveredOrigins = new Map<string, Set<ScreenOrigin>>();
  const skippedOrigins = new Map<string, { url: string; origins: Set<ScreenOrigin> }>();
  const discoverUrl = (value: string) => discoverTarget(value)?.url;
  let next = 0;
  let added = 0;
  let limitReached = false;

  function origins(shot: Shot): ScreenOrigin[] {
    const planned = explicit.get(shot.screen);
    if (planned?.click) return ["plan"];

    const url = discoverUrl(shot.url);
    const found = url && discoveredOrigins.get(screenKey(url));
    return [...new Set<ScreenOrigin>([...(planned ? (["plan"] as const) : []), ...(found ?? [])])];
  }

  const usedLabels = new Set(screens.map(({ label }) => label));

  for (const screen of plan.discover ? screens : []) {
    if (screen.click) continue;

    const url = discoverUrl(screen.path);
    if (url) discoveredOrigins.set(screenKey(url), new Set());
  }

  function add(location: string, origin: ScreenOrigin): boolean {
    const target = discoverTarget(location);
    if (!target) return false;
    const { url } = target;
    const key = screenKey(url);

    const previousOrigins = discoveredOrigins.get(key);
    if (previousOrigins) {
      previousOrigins.add(origin);
      return false;
    }

    if (target.skipped) {
      const skipped = skippedOrigins.get(key) ?? {
        url: url.href,
        origins: new Set<ScreenOrigin>(),
      };
      skipped.origins.add(origin);
      skippedOrigins.set(key, skipped);
      return false;
    }

    if (added >= plan.maxDiscoveredScreens) {
      limitReached = true;
      return false;
    }

    discoveredOrigins.set(key, new Set([origin]));

    const name = routeLabel(url, base);
    let label = name;

    for (let copy = 2; usedLabels.has(label); copy++) {
      label = `${name} (${copy})`;
    }

    usedLabels.add(label);
    screens.push({ label, path: url.href });
    added++;

    return true;
  }

  const pending = {
    hasPending: () => next < screens.length,
    take: () => (next < screens.length ? screens[next++] : undefined),
    origins,
  };
  const skipped = () =>
    [...skippedOrigins.values()].map(({ url, origins }) => ({ url, origins: [...origins] }));
  return { pending, add, counts: () => ({ added, limitReached }), skipped };
}

// Chromium renders a file: directory as a listing, so discovery starts at its index.html.
function discoveryEntry(base: URL, basePath: string): string {
  if (base.protocol !== "file:")
    return inApplication(base.pathname, basePath) ? base.href : `${basePath}/`;
  if (!base.pathname.endsWith("/")) return base.href;

  const index = new URL("index.html", base);
  if (!existsSync(fileURLToPath(index))) {
    throw new Error(
      `Point the file URL at an HTML file or a directory with index.html: ${base.href}`,
    );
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
  const discoverTarget = (value: string) =>
    screenTarget(value, base, basePath, plan.ignoreQueryParams);
  const discoverUrl = (value: string) => screenUrl(value, base, basePath, plan.ignoreQueryParams);
  const { pending, add, counts, skipped } = createScreenQueue(plan, base, discoverTarget);
  if (!plan.discover) return pending;

  const discovery: DiscoveryProgress = { warnings: [] };

  async function onLinks(page: Page): Promise<void> {
    if (!discoverUrl(page.url())) return;

    const links = await page
      .locator("a[href]:not([download]), area[href]:not([download])")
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

  await sitemapScreens(
    browser,
    plan.context,
    base,
    basePath,
    (url) => add(url, "sitemap"),
    discovery.warnings,
    plan.navigationTimeout,
  );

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
      ? runtimeRoutes(
          base,
          patterns,
          sources.matcher.matches,
          (url, origin) => {
            if (add(url, origin) && discovery.source) discovery.source.runtime++;
          },
          basePath,
          sources.matcher.restMayBeEmpty,
        )
      : undefined;

  const indexWarning = await runtime?.index(browser, plan.context, plan.navigationTimeout);

  if (indexWarning) discovery.warnings.push(indexWarning);

  function report(shots: Shot[]): DiscoveryReport {
    const routes =
      discovery.source && sources?.matcher.coverage(capturedPaths(shots, base, basePath));
    return buildDiscoveryReport(
      discovery,
      counts(),
      runtime?.limited ?? false,
      basePath,
      routes,
      skipped(),
    );
  }

  return { ...pending, hooks: { onLinks, observeRuntime: runtime?.observe }, report };
}
