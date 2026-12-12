import { join } from "node:path";
import type { Browser, Page } from "playwright";
import { draftFor } from "./checks.mts";
import type { Check, Status } from "./checks.mts";
import { createColorProbe } from "./probe.mts";
import type { Box, ColorProbe, Pending } from "./probe.mts";
import { filePart } from "./plan.mts";
import type { ColorPlan, Theme } from "./plan.mts";
import { backgrounds } from "./sampling.mts";
import { discoverTargets } from "./state-targets.mts";
import type { RecordCheck, Target } from "./state-targets.mts";
import { auditStates } from "./states.mts";

export type { Check, Kind, Status } from "./checks.mts";

async function scanScreens(
  page: Page,
  probe: ColorProbe,
  plan: ColorPlan,
  theme: Theme,
  outDir: string,
  add: RecordCheck,
) {
  const options = { scope: plan.scope, ignore: plan.ignore };

  // Page pass: every screen in the default state.
  const measured = new Set<string>();
  const pending = new Map<string, Pending>();
  let count = 0;
  async function measureScreen(name: string) {
    await page.waitForTimeout(100);
    const found = await probe.evaluate((probe, options) => probe.collect(options), {
      ...options,
      within: null,
      skip: [...measured],
    });
    for (const item of found.pending) pending.set(item.key, item);
    if (!found.items.length) return;

    const bins = await backgrounds(page, probe, found.items);
    const marks: { box: Box; label: string; right: boolean }[] = [];
    const problems: Check[] = [];
    for (const item of found.items) {
      measured.add(item.key);
      pending.delete(item.key);
      const check = add(draftFor(item, bins, plan), "page");
      if (check.status === "failed" || check.status === "review") {
        problems.push(check);
        marks.push({ box: item.box, label: String(check.index), right: item.kind === "boundary" });
      }
    }
    if (marks.length) {
      const evidence = join(outDir, `${filePart(theme.name)}-${name}.png`);
      await probe.evaluate((probe, marks) => probe.overlay(marks), marks);
      try {
        await page.screenshot({ path: evidence, animations: "disabled" });
      } finally {
        await probe.evaluate((probe) => probe.clearOverlay());
      }
      for (const check of problems) check.evidence = evidence;
    }
  }

  for (let screen = 0; screen < plan.maxScreens; screen++) {
    const { moved } = await probe.evaluate((probe, screen) => probe.scrollToScreen(screen), screen);
    if (!moved) break;
    count++;
    await measureScreen(`screen-${screen + 1}`);
  }
  // Text taller than the overlap between screens is cut off on both sides of a screen edge.
  // Positions halfway between screens show it whole when it is up to about half a screen tall.
  let lastY: number | null = null;
  for (let screen = 0; screen < count - 1; screen++) {
    if (![...pending.values()].some(({ reason }) => reason === "offscreen")) break;
    const { y } = await probe.evaluate(
      (probe, screen) => probe.scrollToScreen(screen),
      screen + 0.5,
    );
    if (y === lastY) break;
    lastY = y;
    await measureScreen(`screen-${screen + 1}-${screen + 2}`);
  }
  return { count, pending: [...pending.values()].filter((item) => !measured.has(item.key)) };
}

export async function auditColors(
  browser: Browser,
  url: string,
  plan: ColorPlan,
  { outDir }: { outDir: string },
) {
  const checks: Check[] = [];
  const notReached: (Pending & { theme: string })[] = [];
  const stateTargets: (Omit<Target, "id"> & { theme: string })[] = [];
  const scopeGaps: { theme: string; scope: string; reason: "scope-not-found" | "no-checks" }[] = [];
  const screens: { theme: string; count: number }[] = [];
  let error: string | null = null;

  async function auditTheme(theme: Theme) {
    const context = await browser.newContext({
      viewport: plan.viewport,
      deviceScaleFactor: 1,
      colorScheme: theme.colorScheme,
      reducedMotion: "reduce",
    });
    context.setDefaultTimeout(plan.timeoutMs);
    try {
      const page = await context.newPage();
      await page.goto(url, { waitUntil: "load", timeout: 30_000 });
      if (theme.htmlClass || Object.keys(theme.htmlAttributes).length) {
        await page.evaluate(({ htmlClass, htmlAttributes }) => {
          if (htmlClass) document.documentElement.classList.add(htmlClass);
          for (const [name, value] of Object.entries(htmlAttributes))
            document.documentElement.setAttribute(name, value);
        }, theme);
      }
      if (plan.waitFor) await page.locator(plan.waitFor).first().waitFor({ state: "visible" });
      if (plan.settleMs) await page.waitForTimeout(plan.settleMs);

      const probe = await createColorProbe(page);
      await probe.evaluate((probe) => probe.freezeTransitions());
      const hasScope = await probe.evaluate((probe, scope) => probe.hasScope(scope), plan.scope);
      let hasScopedCheck = false;
      const add: RecordCheck = (draft, context, inScope = true) => {
        if (inScope && draft.status !== "unmeasured") hasScopedCheck = true;
        const check = { index: checks.length + 1, theme: theme.name, context, ...draft };
        checks.push(check);
        return check;
      };

      const { count, pending } = await scanScreens(page, probe, plan, theme, outDir, add);
      screens.push({ theme: theme.name, count });
      for (const item of pending) notReached.push({ ...item, theme: theme.name });

      const targets = await discoverTargets(page, probe, plan, add);
      for (const { id: _id, ...target } of targets)
        stateTargets.push({ theme: theme.name, ...target });
      await auditStates({ page, probe, plan, theme, outDir, add }, targets);
      if (!hasScope || !hasScopedCheck) {
        scopeGaps.push({
          theme: theme.name,
          scope: plan.scope,
          reason: hasScope ? "no-checks" : "scope-not-found",
        });
      }
    } finally {
      await context.close();
    }
  }

  try {
    for (const theme of plan.themes) await auditTheme(theme);
  } catch (caught) {
    error = caught instanceof Error ? caught.message : String(caught);
  }

  const statuses = ["passed", "failed", "review", "exempt", "unmeasured"] as const;
  const summary = Object.fromEntries(
    statuses.map((status) => [status, checks.filter((check) => check.status === status).length]),
  ) as Record<Status, number>;

  return {
    summary,
    coverage: {
      screens,
      scopeGaps,
      stateTargets,
      notReachedCount: notReached.length,
      notReached: notReached.slice(0, 30),
    },
    checks,
    error,
  };
}
