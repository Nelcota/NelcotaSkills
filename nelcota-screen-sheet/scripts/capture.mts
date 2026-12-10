import { join } from "node:path";
import type { Browser, Page, Response } from "playwright";
import { screenSlug } from "./plan.mts";
import type { Plan, Screen, Viewport } from "./plan.mts";

export type CaptureHooks = {
  onLinks?: ((page: Page) => Promise<void>) | undefined;
  observeRuntime?: ((page: Page) => () => Promise<void>) | undefined;
};

type CaptureOptions = {
  base: URL;
  outDir: string;
  allowActions: boolean;
  hooks?: CaptureHooks | undefined;
};

type Overflow = { width: number; scrollWidth: number; offenders: string[] };
type PageError = { text: string; resourceUrl?: string };
export type Shot = {
  screen: string;
  viewport: string;
  url: string;
  finalUrl?: string;
  expectedUrl?: string;
  file: string | null;
  status: "ok" | "issues" | "skipped" | "failed";
  httpStatus?: number | null;
  overflow?: Overflow;
  issues: string[];
};

export const errorText = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).split("\n")[0] ?? "";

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

  const root = document.body ?? document.documentElement;
  const crossing = [...root.querySelectorAll("*")].filter((element) => {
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

function httpStatusIssue(httpStatus: number | null, expected: number | undefined): string | undefined {
  if (expected !== undefined) {
    if (httpStatus === expected) return;
    return `HTTP ${httpStatus ?? "status unavailable"}, expected ${expected}`;
  }

  if (httpStatus === null || httpStatus < 400) return;
  return `HTTP ${httpStatus}, expected 200`;
}

function collectIssues(
  httpStatus: number | null,
  screen: Screen,
  overflow: Overflow,
  pageErrors: string[],
) {
  const issues: string[] = [];
  const statusIssue = httpStatusIssue(httpStatus, screen.expectStatus);
  if (statusIssue !== undefined) issues.push(statusIssue);

  if (overflow.scrollWidth > overflow.width + 1) {
    const where = overflow.offenders.join(", ") || "no single element";
    issues.push(
      `Horizontal overflow: ${overflow.scrollWidth}px of content in ${overflow.width}px (${where})`,
    );
  }

  return [...issues, ...pageErrors];
}

async function prepareScreen(page: Page, screen: Screen, url: string, expectedUrl: string): Promise<void> {
  const startUrl = page.url();
  if (startUrl !== url && startUrl !== expectedUrl) return;

  if (screen.click) {
    await page.locator(screen.click).click();
    await settle(page);
  }
  if (screen.waitFor) await page.locator(screen.waitFor).waitFor();
}

async function capture(
  browser: Browser,
  plan: Plan,
  screen: Screen,
  url: string,
  expectedUrl: string,
  viewport: Viewport,
  file: string,
  allowActions: boolean,
  hooks: CaptureHooks,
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
  const pageErrors: PageError[] = [];
  const documentResponses: Response[] = [];
  const relevantErrors = () => {
    const failedDocuments = new Set(documentResponses
      .filter((response) => response.status() >= 400).map((response) => response.url()));
    return pageErrors.filter(({ resourceUrl }) => !resourceUrl || !failedDocuments.has(resourceUrl))
      .map(({ text }) => text);
  };

  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);

    const collectRuntime = hooks.observeRuntime?.(page);

    page.on("response", (response) => {
      const request = response.request();
      if (!request.isNavigationRequest() || request.resourceType() !== "document") return;
      try {
        if (response.frame() === page.mainFrame()) documentResponses.push(response);
      } catch {
        // An initial request for a new child frame can precede creation of its Playwright Frame.
      }
    });
    page.on("console", (message) => {
      if (message.type() !== "error") return;
      const text = message.text();
      pageErrors.push({
        text: `Console error: ${text.slice(0, 200)}`,
        ...(text.startsWith("Failed to load resource") && { resourceUrl: message.location().url }),
      });
    });
    page.on("pageerror", (error) =>
      pageErrors.push({ text: `Page error: ${errorText(error).slice(0, 200)}` }),
    );

    const initialResponse = await page.goto(url, { waitUntil: "load" });
    await settle(page);

    await prepareScreen(page, screen, url, expectedUrl);

    // The navigation entry identifies the loaded document even after a history update.
    const { finalUrl, documentUrl } = await page.evaluate(() => ({
      finalUrl: location.href,
      documentUrl: performance.getEntriesByType("navigation")[0]?.name.split("#")[0],
    }));
    const response = documentUrl
      ? documentResponses.findLast((candidate) => candidate.url().split("#")[0] === documentUrl) ?? initialResponse
      : documentResponses.at(-1) ?? initialResponse;
    const unexpectedDestination = finalUrl !== expectedUrl;
    const canDiscover = !unexpectedDestination && (!response || response.ok());

    if (canDiscover) await hooks.onLinks?.(page);

    const overflow = await page.evaluate(measureOverflow);
    await page.screenshot({
      path: file,
      fullPage: screen.fullPage ?? false,
      animations: "disabled",
      caret: "hide",
    });

    if (canDiscover) await collectRuntime?.();

    const httpStatus = response?.status() ?? null;
    const issues = collectIssues(httpStatus, screen, overflow, relevantErrors());
    if (unexpectedDestination) {
      issues.unshift(`Unexpected destination: ${finalUrl} (expected ${expectedUrl})`);
    }
    return {
      ...shot,
      ...(finalUrl !== url && { finalUrl }),
      ...(unexpectedDestination && { expectedUrl }),
      file,
      status: issues.length ? "issues" : "ok",
      httpStatus,
      overflow,
      issues,
    };
  } catch (error) {
    return { ...shot, file: null, status: "failed", issues: [errorText(error), ...relevantErrors()] };
  } finally {
    await context.close();
  }
}

function shotFilename(screen: Screen, viewport: Viewport, usedFiles: Set<string>): string {
  const stem = `${screenSlug(screen.label)}-${screenSlug(viewport[0])}`;
  let filename = `${stem}.png`;

  for (let suffix = 2; usedFiles.has(filename) || /^sheet-\d+\.png$/.test(filename); suffix++) {
    filename = `${stem}-${suffix}.png`;
  }

  usedFiles.add(filename);
  return filename;
}

export async function captureScreens(
  browser: Browser,
  plan: Plan,
  screens: Screen[],
  { base, outDir, allowActions, hooks = {} }: CaptureOptions,
): Promise<Shot[]> {
  const shots: Shot[] = [];
  const usedFiles = new Set<string>();

  // Discovery can append screens to this queue during a capture.
  for (const screen of screens) {
    const url = new URL(screen.path, base).href;
    const expectedUrl = screen.expectPath === undefined ? url : new URL(screen.expectPath, base).href;

    for (const viewport of plan.viewports) {
      const file = join(outDir, shotFilename(screen, viewport, usedFiles));
      const shot = await capture(browser, plan, screen, url, expectedUrl, viewport, file, allowActions, hooks);
      shots.push(shot);
    }
  }

  return shots;
}
