import type { Shot } from "./capture.mts";

export type ScreenOrigin =
  | "plan"
  | "entry"
  | "link"
  | "sitemap"
  | "source"
  | "build"
  | "runtime"
  | "index";

type RouteCoverage = {
  unresolved: string[];
  ambiguous: { path: string; patterns: string[] }[];
};

type SourceDiscovery = {
  frameworks: string[];
  added: number;
  parameterized: string[];
  generated: number;
  runtime: number;
};

export type DiscoveryProgress = {
  warnings: string[];
  source?: SourceDiscovery;
};

type QueueProgress = {
  added: number;
  limitReached: boolean;
};

type SkippedScreen = { url: string; origins: ScreenOrigin[] };

export type DiscoveryReport = QueueProgress & {
  warnings: string[];
  skipped?: SkippedScreen[];
  source?: SourceDiscovery & {
    unresolved: string[];
    ambiguous?: RouteCoverage["ambiguous"];
  };
};

export function buildDiscoveryReport(
  progress: DiscoveryProgress,
  queue: QueueProgress,
  runtimeLimited: boolean,
  basePath: string,
  routes?: RouteCoverage,
  skipped: SkippedScreen[] = [],
): DiscoveryReport {
  const warnings = [...progress.warnings];
  if (runtimeLimited) {
    warnings.push("Runtime discovery skipped JSON responses at its response count or size limit.");
  }
  const source = progress.source && {
    ...progress.source,
    frameworks: [...progress.source.frameworks],
    parameterized: [...progress.source.parameterized],
    unresolved: [...(routes?.unresolved ?? [])],
    ...(routes?.ambiguous.length && {
      ambiguous: routes.ambiguous.map(({ path, patterns }) => ({
        path: basePath + path,
        patterns: [...patterns],
      })),
    }),
  };
  return {
    ...queue,
    warnings,
    ...(skipped.length > 0 && {
      skipped: skipped.map(({ url, origins }) => ({ url, origins: [...origins] })),
    }),
    ...(source && { source }),
  };
}

export function meetsCaptureExpectation({ file, expectedUrl, expectedHttpStatus }: Shot): boolean {
  return file !== null && expectedUrl === undefined && expectedHttpStatus === undefined;
}

export function buildCoverage(
  shots: Shot[],
  origins: (shot: Shot) => ScreenOrigin[],
  discovery: DiscoveryReport | undefined,
) {
  const screens = shots.map((shot) => ({
    screen: shot.screen,
    url: shot.url,
    viewport: shot.viewport,
    origins: origins(shot),
    status: shot.status,
    file: shot.file,
    ...(shot.finalUrl && { finalUrl: shot.finalUrl }),
    ...(shot.expectedUrl && { expectedUrl: shot.expectedUrl }),
    ...(shot.expectedHttpStatus !== undefined && { expectedHttpStatus: shot.expectedHttpStatus }),
    ...(shot.httpStatus !== undefined && { httpStatus: shot.httpStatus }),
    ...(!meetsCaptureExpectation(shot) && { reasons: shot.issues }),
  }));

  const unresolved = discovery?.source?.unresolved ?? [];
  const ambiguous = discovery?.source?.ambiguous ?? [];
  const missing = shots.filter((shot) => !meetsCaptureExpectation(shot)).length;
  const limitReached = discovery?.limitReached ?? false;
  const warnings = discovery?.warnings ?? [];
  const skipped = discovery?.skipped ?? [];
  // A project route skipped as a session or destructive action was never captured.
  const skippedRoutes = skipped.filter(({ origins }) =>
    origins.some((origin) => origin === "source" || origin === "build"),
  ).length;

  return {
    complete:
      missing === 0 &&
      unresolved.length === 0 &&
      !ambiguous.length &&
      !limitReached &&
      !warnings.length &&
      skippedRoutes === 0,
    requested: screens.length,
    captured: screens.length - missing,
    missing,
    unresolved,
    ...(ambiguous.length > 0 && { ambiguous }),
    limitReached,
    warnings,
    ...(skipped.length > 0 && { skipped }),
    screens,
  };
}
