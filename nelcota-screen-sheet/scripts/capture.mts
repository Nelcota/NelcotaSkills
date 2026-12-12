import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type { Browser, Page, Response } from "playwright";
import { isSessionAction, sameScreen } from "./discovery.mts";
import { screenSlug } from "./plan.mts";
import type { CaptureCondition, Plan, Screen, Viewport } from "./plan.mts";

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

const stateTimeoutMs = 10_000;

export type Shot = {
  screen: string;
  viewport: string;
  url: string;
  finalUrl?: string;
  expectedUrl?: string;

  file: string | null;
  status: "ok" | "issues" | "skipped" | "failed";
  httpStatus?: number | null;
  expectedHttpStatus?: number;

  overflow?: Overflow;
  issues: string[];
};

// Keeps the message with its cause, such as the missing file behind a storage state error,
// and drops Playwright's call log.
export function errorText(error: unknown): string {
  const lines = (error instanceof Error ? error.message : String(error)).split(/\r?\n/);
  const end = lines.findIndex((line) => line.trim() === "Call log:");
  return lines
    .slice(0, end === -1 ? undefined : end)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(" ");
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
// Offenders are the innermost elements that cross the right edge of the page, furthest first.
// Fixed elements and their content do not widen the page, and an ancestor that clips or scrolls
// horizontally contains its content, so only that ancestor can be an offender.
function measureOverflow(): Overflow {
  const width = document.documentElement.clientWidth;
  const scrollWidth = document.documentElement.scrollWidth;

  if (scrollWidth <= width + 1) return { width, scrollWidth, offenders: [] };

  const root = document.body ?? document.documentElement;
  const contained = (element: Element) => {
    if (getComputedStyle(element).position === "fixed") return true;
    for (
      let ancestor = element.parentElement;
      ancestor && ancestor !== root;
      ancestor = ancestor.parentElement
    ) {
      const style = getComputedStyle(ancestor);
      if (style.position === "fixed" || style.overflowX !== "visible") return true;
    }
    return false;
  };
  const crossing = [...root.querySelectorAll("*")].flatMap((element) => {
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.right > width + 1 && !contained(element)
      ? [{ element, right: box.right }]
      : [];
  });
  const innermost = crossing
    .filter(
      ({ element }) =>
        !crossing.some((other) => other.element !== element && element.contains(other.element)),
    )
    .toSorted((a, b) => b.right - a.right)
    .map(({ element }) => element);
  const describe = (element: Element) => {
    const classes = [...element.classList]
      .slice(0, 2)
      .map((name) => `.${name}`)
      .join("");
    return `${element.localName}${element.id ? `#${element.id}` : ""}${classes}`;
  };
  return { width, scrollWidth, offenders: innermost.slice(0, 3).map(describe) };
}

function httpStatusIssue(
  httpStatus: number | null,
  expected: number | undefined,
): string | undefined {
  if (expected !== undefined) {
    if (httpStatus === expected) return;
    return `HTTP ${httpStatus ?? "status unavailable"}, expected ${expected}`;
  }

  if (httpStatus === null || httpStatus < 400) return;
  return `HTTP ${httpStatus}, expected 200`;
}

function collectIssues(statusIssue: string | undefined, overflow: Overflow, pageErrors: string[]) {
  const issues: string[] = [];
  if (statusIssue !== undefined) issues.push(statusIssue);

  if (overflow.scrollWidth > overflow.width + 1) {
    const where = overflow.offenders.join(", ") || "no single element";
    issues.push(
      `Horizontal overflow: ${overflow.scrollWidth}px of content in ${overflow.width}px (${where})`,
    );
  }

  return [...issues, ...pageErrors];
}

async function waitForCondition(
  page: Page,
  condition: CaptureCondition,
  leftExpectedPath: () => boolean,
) {
  const locator = page.locator(condition.selector);
  const deadline = performance.now() + stateTimeoutMs;
  while (!leftExpectedPath()) {
    const ready = await locator.evaluateAll((elements, condition) => {
      const visible = elements.filter((element) => {
        const bounds = element.getBoundingClientRect();
        return (
          bounds.width > 0 &&
          bounds.height > 0 &&
          element.checkVisibility({ opacityProperty: true, visibilityProperty: true })
        );
      });
      if (condition.state === "hidden") return visible.length === 0;
      const [element] = visible;
      if (elements.length !== 1 || !element) return false;
      const text =
        (element instanceof HTMLElement ? element.innerText : element.textContent)
          ?.replace(/\s+/g, " ")
          .trim() ?? "";
      return (
        (condition.text === undefined || text === condition.text.replace(/\s+/g, " ").trim()) &&
        (condition.attribute === undefined ||
          element.getAttribute(condition.attribute.name) === condition.attribute.value)
      );
    }, condition);
    if (ready) return;
    const remaining = deadline - performance.now();
    if (remaining <= 0)
      throw new Error(`Timed out waiting for screen state: ${JSON.stringify(condition)}`);
    await delay(Math.min(50, remaining));
  }
}

async function prepareScreen(
  page: Page,
  screen: Screen,
  url: string,
  expectedUrl: string,
): Promise<void> {
  const leftExpectedPath = () =>
    !sameScreen(page.url(), url) && !sameScreen(page.url(), expectedUrl);
  if (leftExpectedPath()) return;

  if (screen.click) {
    await page.locator(screen.click).click();
    await settle(page);
  }
  if (!screen.waitFor || leftExpectedPath()) return;
  try {
    if (typeof screen.waitFor === "string") {
      await page.locator(screen.waitFor).waitFor();
    } else {
      await waitForCondition(page, screen.waitFor, leftExpectedPath);
    }
  } catch (error) {
    if (sameScreen(page.url(), expectedUrl)) throw error;
  }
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
    const failedDocuments = new Set(
      documentResponses
        .filter((response) => response.status() >= 400)
        .map((response) => response.url()),
    );
    return pageErrors
      .filter(({ resourceUrl }) => !resourceUrl || !failedDocuments.has(resourceUrl))
      .map(({ text }) => text);
  };

  try {
    const page = await context.newPage();
    page.setDefaultTimeout(stateTimeoutMs);
    page.setDefaultNavigationTimeout(plan.navigationTimeout);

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
      ? (documentResponses.findLast((candidate) => candidate.url().split("#")[0] === documentUrl) ??
        initialResponse)
      : (documentResponses.at(-1) ?? initialResponse);
    const unexpectedDestination = !sameScreen(finalUrl, expectedUrl);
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
    const statusIssue = httpStatusIssue(httpStatus, screen.expectStatus);
    const issues = collectIssues(statusIssue, overflow, relevantErrors());
    if (unexpectedDestination) {
      issues.unshift(`Unexpected destination: ${finalUrl} (expected ${expectedUrl})`);
      // A redirect or script can reach sign-out after the request passed the discovery filter.
      const destination = URL.parse(finalUrl);
      if (destination && isSessionAction(destination)) {
        issues.unshift(
          `Reached a sign-out or destructive URL: ${finalUrl}. Later captures may have lost the session`,
        );
      }
    }
    return {
      ...shot,
      ...(finalUrl !== url && { finalUrl }),
      ...(unexpectedDestination && { expectedUrl }),
      ...(statusIssue && { expectedHttpStatus: screen.expectStatus ?? 200 }),
      file,
      status: issues.length ? "issues" : "ok",
      httpStatus,
      overflow,
      issues,
    };
  } catch (error) {
    return {
      ...shot,
      file: null,
      status: "failed",
      issues: [errorText(error), ...relevantErrors()],
    };
  } finally {
    await context.close();
  }
}

function shotFilename(screen: Screen, viewport: Viewport, usedFiles: Set<string>): string {
  const stem = `${screenSlug(screen.label)}-${screenSlug(viewport[0])}`;
  let filename = `${stem}.png`;

  // Windows and macOS file systems ignore case, so compare names the same way.
  for (
    let suffix = 2;
    usedFiles.has(filename.toLowerCase()) || /^sheet-\d+\.png$/i.test(filename);
    suffix++
  ) {
    filename = `${stem}-${suffix}.png`;
  }

  usedFiles.add(filename.toLowerCase());
  return filename;
}

export async function captureScreens(
  browser: Browser,
  plan: Plan,
  takeScreen: () => Screen | undefined,
  { base, outDir, allowActions, hooks = {} }: CaptureOptions,
): Promise<Shot[]> {
  const shots: Shot[] = [];
  const usedFiles = new Set<string>();

  // Discovery can enqueue screens while the current screen is being captured.
  for (let screen = takeScreen(); screen; screen = takeScreen()) {
    const url = new URL(screen.path, base).href;
    const expectedUrl =
      screen.expectPath === undefined ? url : new URL(screen.expectPath, base).href;

    for (const viewport of plan.viewports) {
      const file = join(outDir, shotFilename(screen, viewport, usedFiles));
      const shot = await capture(
        browser,
        plan,
        screen,
        url,
        expectedUrl,
        viewport,
        file,
        allowActions,
        hooks,
      );
      shots.push(shot);
    }
  }

  return shots;
}
