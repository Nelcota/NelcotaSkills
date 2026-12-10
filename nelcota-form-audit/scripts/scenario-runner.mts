import { join } from "node:path";
import type { Browser, Locator, Page } from "playwright";
import type { FormPlan } from "./plan.mts";
import type { Outcome } from "./scenario-outcomes.mts";
import { captureActivations, interceptSubmissions } from "./submission.mts";
import type { SubmissionMock } from "./submission.mts";

export type Probe = Awaited<ReturnType<typeof interceptSubmissions>>;
type Capture = Awaited<ReturnType<typeof captureActivations>>;
export type Case = {
  page: Page;
  form: Locator;
  submit: Locator;
  probe: Probe;
  capture: Capture;
};
type Definition = {
  check: "empty-submit" | "field-message" | "preserve-on-error" | "duplicate-submit" | "duplicate-submit-enter";
  expected: string;
  field?: string;
  invalidCase?: number;
};
export type Check = Definition & Outcome & {
  passed: boolean;
  screenshot?: string;
};

export type Scenario = {
  definition: Definition;
  mock: SubmissionMock;
  verify: (scenario: Case) => Promise<Outcome>;
  subsequentMock?: SubmissionMock;
};

export function createScenarioRunner(browser: Browser, url: URL, plan: FormPlan, outDir: string) {
  const endpoint = new URL(plan.endpoint, url);

  return async function runScenario(
    { definition, mock, verify, subsequentMock }: Scenario,
    index: number,
  ): Promise<Check> {
    const context = await browser.newContext({ serviceWorkers: "block" });
    let probe: Probe | undefined;

    try {
      const page = await context.newPage();
      const interception = await interceptSubmissions(page, endpoint, mock, plan.expectedJson, subsequentMock);
      probe = interception;
      const capture = await captureActivations(page);
      page.setDefaultTimeout(plan.timeoutMs);
      await page.goto(url.href, { waitUntil: "load", timeout: 30_000 });

      const form = page.locator(plan.form);
      const locate = async (locator: Locator, selector: string) => {
        if (!await locator.count()) {
          await locator.first().waitFor({ state: "attached" }).catch((error: unknown) => {
            if (!(error instanceof Error) || error.name !== "TimeoutError") throw error;
          });
        }
        return { selector, matches: await locator.count() };
      };
      const formMatch = await locate(form, plan.form);
      const controls = formMatch.matches === 1
        ? await Promise.all(plan.fields.map(({ selector }) => locate(form.locator(selector), selector)))
        : [formMatch];
      const unavailable = controls.filter(({ matches }) => matches !== 1);
      let outcome: Outcome;
      try {
        outcome = unavailable.length
          ? { status: "unmeasured", evidence: { reason: "form-or-field-unavailable", unavailable, ...interception.counts() } }
          : await verify({ page, form, submit: form.locator(plan.submit), probe: interception, capture });
      } catch (error) {
        if (!(error instanceof Error) ||
            (error.name !== "TimeoutError" && !/strict mode violation|element is not an? |element is neither|not attached|execution context was destroyed/i
              .test(error.message))) throw error;
        outcome = {
          status: "unmeasured",
          evidence: { reason: "scenario-interrupted", ...interception.counts() },
        };
      }
      const result = { ...definition, ...outcome, passed: outcome.status === "passed" };

      if (result.passed) return result;

      const screenshot = join(outDir, `${index + 1}-${result.check}.png`);
      try {
        await page.screenshot({ path: screenshot, timeout: 3000 });
        return { ...result, screenshot };
      } catch {
        return { ...result, evidence: { ...result.evidence, screenshotUnavailable: true } };
      }
    } finally {
      try {
        probe?.release();
      } finally {
        await context.close();
      }
    }
  };
}
