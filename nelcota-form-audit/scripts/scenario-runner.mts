import { join } from "node:path";
import type { Browser, Locator, Page } from "playwright";
import { resolveIgnoreWrites } from "./plan.mts";
import type { FormPlan } from "./plan.mts";
import { ValueNotAccepted } from "./scenario-actions.mts";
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
  check:
    | "empty-submit"
    | "field-message"
    | "preserve-on-error"
    | "duplicate-submit"
    | "duplicate-submit-enter";
  expected: string;
  field?: string;
  invalidCase?: number;
};
export type Check = Definition &
  Outcome & {
    passed: boolean;
    screenshot?: string;
  };

export type Scenario = {
  definition: Definition;
  mock: SubmissionMock;
  verify: (scenario: Case) => Promise<Outcome>;
  subsequentMock?: SubmissionMock;
};

const validationChecks = new Set<Definition["check"]>(["empty-submit", "field-message"]);

// The runner fills and empties text-like inputs, textareas, and contenteditable elements.
function unsupportedControl(element: Element): string | null {
  if (element instanceof HTMLInputElement) {
    return ["text", "search", "tel", "url", "email", "password", "number"].includes(element.type)
      ? null
      : `input[type=${element.type}]`;
  }
  if (
    element instanceof HTMLTextAreaElement ||
    (element instanceof HTMLElement && element.isContentEditable)
  )
    return null;
  return element.localName;
}

export function createScenarioRunner(browser: Browser, url: URL, plan: FormPlan, outDir: string) {
  const endpoint = new URL(plan.endpoint, url);
  const ignoreWrites = resolveIgnoreWrites(plan, url);

  return async function runScenario(
    { definition, mock, verify, subsequentMock }: Scenario,
    index: number,
  ): Promise<Check> {
    const context = await browser.newContext({ serviceWorkers: "block" });
    let probe: Probe | undefined;

    try {
      const page = await context.newPage();
      const interception = await interceptSubmissions(
        page,
        endpoint,
        mock,
        plan.expectedJson,
        subsequentMock,
        ignoreWrites,
      );
      probe = interception;
      const capture = await captureActivations(page);
      page.setDefaultTimeout(plan.timeoutMs);
      await page.goto(url.href, { waitUntil: "load", timeout: 30_000 });
      interception.arm();
      const navigated = () => interception.navigations() > 0 || interception.pageNavigations() > 0;

      const form = page.locator(plan.form);
      const locate = async (locator: Locator, selector: string) => {
        if (!(await locator.count())) {
          await locator
            .first()
            .waitFor({ state: "attached" })
            .catch((error: unknown) => {
              if (!(error instanceof Error) || error.name !== "TimeoutError") throw error;
            });
        }
        return { selector, matches: await locator.count() };
      };
      const formMatch = await locate(form, plan.form);
      const controls =
        formMatch.matches === 1
          ? await Promise.all(
              plan.fields.map(({ selector }) => locate(form.locator(selector), selector)),
            )
          : [formMatch];
      const unavailable = controls.filter(({ matches }) => matches !== 1);
      const unsupported = unavailable.length
        ? []
        : (
            await Promise.all(
              plan.fields.map(async ({ selector }) => ({
                selector,
                control: await form.locator(selector).evaluate(unsupportedControl),
              })),
            )
          ).filter(({ control }) => control !== null);
      let outcome: Outcome;
      try {
        outcome = unavailable.length
          ? {
              status: "unmeasured",
              evidence: {
                reason: "form-or-field-unavailable",
                unavailable,
                ...interception.counts(),
              },
            }
          : unsupported.length
            ? {
                status: "unmeasured",
                evidence: { reason: "unsupported-control", unsupported, ...interception.counts() },
              }
            : await verify({
                page,
                form,
                submit: form.locator(plan.submit),
                probe: interception,
                capture,
              });
      } catch (error) {
        const refused = error instanceof ValueNotAccepted;
        if (
          !refused &&
          !navigated() &&
          (!(error instanceof Error) ||
            (error.name !== "TimeoutError" &&
              !/strict mode violation|element is not an? |element is neither|not attached|execution context was destroyed/i.test(
                error.message,
              )))
        )
          throw error;
        // The report names the refusing control and omits the planned value.
        outcome = {
          status: "unmeasured",
          evidence: refused
            ? { reason: "value-not-accepted", selector: error.selector, ...interception.counts() }
            : { reason: "scenario-interrupted", ...interception.counts() },
        };
      }
      // Validation checks still fail on any write. Response checks need a page that stays loaded.
      // A native submission is a write navigation. A redirect or GET form replaces the page that shows the response.
      if (navigated() && (outcome.status !== "failed" || !validationChecks.has(definition.check))) {
        const native = interception.navigations() > 0;
        const { retry: _retry, ...beforeNavigation } = outcome.evidence;
        outcome = {
          status: "unmeasured",
          evidence: {
            reason: native ? "native-submission-unsupported" : "page-navigated",
            ...(native
              ? { navigations: interception.navigations() }
              : { pageNavigations: interception.pageNavigations() }),
            observedStatus: outcome.status,
            ...interception.counts(),
            // The evidence measured before the navigation, such as the fields and the shown response.
            beforeNavigation,
            // The retry keeps its own outcome, so the coverage reports that it ran.
            ...(outcome.evidence.retry !== undefined && { retry: outcome.evidence.retry }),
          },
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
