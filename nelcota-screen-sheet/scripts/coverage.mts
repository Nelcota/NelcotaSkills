import type { Shot } from "./capture.mts";
import type { DiscoveryReport } from "./screen-queue.mts";

export type ScreenOrigin = "plan" | "entry" | "link" | "sitemap" | "source" | "build" | "runtime" | "index";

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
    ...((shot.file === null || shot.expectedUrl) && { reasons: shot.issues }),
  }));

  const unresolved = discovery?.source?.unresolved ?? [];
  const missing = screens.filter(({ file, expectedUrl }) => file === null || expectedUrl !== undefined).length;
  const limitReached = discovery?.limitReached ?? false;
  const warnings = discovery?.warnings ?? [];

  return {
    complete: missing === 0 && unresolved.length === 0 && !limitReached && !warnings.length,
    requested: screens.length,
    captured: screens.length - missing,
    missing,
    unresolved,
    limitReached,
    warnings,
    screens,
  };
}
