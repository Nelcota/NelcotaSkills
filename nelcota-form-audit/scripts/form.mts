import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type { Browser, Locator, Page } from "playwright";
import { inspectFieldError, visibleMessage } from "./feedback.mts";
import type { FormPlan } from "./plan.mts";
import { interceptSubmissions } from "./submission.mts";
import type { SubmissionMock } from "./submission.mts";

type Probe = Awaited<ReturnType<typeof interceptSubmissions>>;
type Case = {
  page: Page;
  form: Locator;
  submit: Locator;
  probe: Probe;
};
type Check = {
  check: "empty-submit" | "field-message" | "preserve-on-error" | "duplicate-submit";
  expected: string;
  passed: boolean;
  evidence: Record<string, unknown>;
  screenshot?: string;
};
type SubmitAttempt = "clicked" | "disabled" | "hidden" | "missing" | "ambiguous" | "unreachable";

async function fill(form: Locator, plan: FormPlan, emptyField?: string) {
  for (const { selector, value } of plan.fields) {
    await form.locator(selector).fill(selector === emptyField ? "" : value);
  }
}

async function readField(form: Locator, selector: string): Promise<string | null> {
  const control = form.locator(selector);
  if (await control.count() !== 1) return null;

  return control.inputValue();
}

async function unavailableSubmit(submit: Locator): Promise<Exclude<SubmitAttempt, "clicked" | "unreachable"> | undefined> {
  const count = await submit.count();
  if (!count) return "missing";
  if (count > 1) return "ambiguous";
  if (!await submit.isVisible()) return "hidden";
  if (await submit.evaluate((element) => element.matches(":disabled"))) return "disabled";
}

async function attemptSubmit(submit: Locator): Promise<SubmitAttempt> {
  try {
    const unavailable = await unavailableSubmit(submit);
    if (unavailable) return unavailable;

    // Playwright scrolls the control into view and checks that it receives the click.
    await submit.click();
    return "clicked";
  } catch (error) {
    if (!(error instanceof Error) || error.name !== "TimeoutError") throw error;
    return "unreachable";
  }
}

export async function auditForm(browser: Browser, url: URL, plan: FormPlan, outDir: string) {
  const checks: Check[] = [];
  const endpoint = new URL(plan.endpoint, url);
  const invalidRequest: SubmissionMock = { status: 422, body: { error: "Invalid registration." } };

  async function run(mock: SubmissionMock, verify: (scenario: Case) => Promise<Check>) {
    const context = await browser.newContext({ serviceWorkers: "block" });
    const probe = await interceptSubmissions(context, endpoint, mock);

    try {
      const page = await context.newPage();
      page.setDefaultTimeout(plan.timeoutMs);
      await page.goto(url.href, { waitUntil: "load", timeout: 30_000 });

      const form = page.locator(plan.form);
      const result = await verify({ page, form, submit: form.locator(plan.submit), probe });

      if (!result.passed) {
        const screenshot = join(outDir, `${checks.length + 1}-${result.check}.png`);
        await page.screenshot({ path: screenshot });
        result.screenshot = screenshot;
      }

      checks.push(result);
    } finally {
      probe.release();
      await context.close();
    }
  }

  await run(invalidRequest, async ({ page, form, submit, probe }) => {
    for (const { selector } of plan.fields) {
      await form.locator(selector).fill("");
    }

    const submitAttempt = await attemptSubmit(submit);
    if (submitAttempt === "clicked") await delay(plan.observationMs);

    const feedback = await Promise.all(plan.fields.map((field) => inspectFieldError(page, form, field)));
    const requests = probe.counts();

    return {
      check: "empty-submit",
      expected: "An empty submit shows field feedback and sends no POST.",
      passed: (submitAttempt === "clicked" || submitAttempt === "disabled") &&
        requests.posts === 0 && requests.blockedWrites === 0 && feedback.some(({ passed }) => passed),
      evidence: { ...requests, submitAttempt, feedback },
    };
  });

  for (const field of plan.fields) {
    await run(invalidRequest, async ({ page, form, submit, probe }) => {
      await fill(form, plan, field.selector);
      const submitAttempt = await attemptSubmit(submit);

      if (submitAttempt === "clicked") {
        await visibleMessage(page, field.error, plan.timeoutMs);
        await delay(plan.observationMs);
      }

      const feedback = await inspectFieldError(page, form, field);
      const requests = probe.counts();

      return {
        check: "field-message",
        expected: "The empty required field has a visible, associated error and sends no POST.",
        passed: submitAttempt === "clicked" && feedback.passed &&
          requests.posts === 0 && requests.blockedWrites === 0,
        evidence: { ...requests, submitAttempt, feedback },
      };
    });
  }

  await run({ status: 503, body: plan.failureBody }, async ({ page, form, submit, probe }) => {
    await fill(form, plan);
    const before = await Promise.all(plan.fields.map(({ selector }) => readField(form, selector)));
    const submitAttempt = await attemptSubmit(submit);
    const errorShown = submitAttempt === "clicked" && await visibleMessage(page, plan.serverError, plan.timeoutMs);
    const fields = await Promise.all(plan.fields.map(async ({ selector }, index) => {
      const after = await readField(form, selector);
      return { field: selector, preserved: after !== null && after === before[index] };
    }));
    const requests = probe.counts();

    return {
      check: "preserve-on-error",
      expected: "An HTTP 503 shows the server error and preserves the values already entered.",
      passed: requests.posts === 1 && requests.blockedWrites === 0 &&
        errorShown && fields.every(({ preserved }) => preserved),
      evidence: { ...requests, submitAttempt, errorShown, fields },
    };
  });

  await run({ status: 200, body: plan.successBody, hold: true }, async ({ page, form, submit, probe }) => {
    await fill(form, plan);
    const submitAttempt = await attemptSubmit(submit);
    const firstPost = submitAttempt === "clicked" && await probe.waitForFirst(plan.timeoutMs);
    const secondAttempt = firstPost ? await attemptSubmit(submit) : "not-attempted";
    const secondClick = secondAttempt === "clicked";
    const verified = secondClick || secondAttempt === "disabled" || secondAttempt === "hidden";

    if (firstPost) await delay(plan.observationMs);

    const pendingPosts = probe.counts().posts;
    probe.release();

    const successShown = firstPost && await visibleMessage(page, plan.success, plan.timeoutMs);
    if (successShown) await delay(plan.observationMs);

    const requests = probe.counts();

    return {
      check: "duplicate-submit",
      expected: "A second attempt during a pending submission leaves a single POST and shows success.",
      passed: firstPost && verified && pendingPosts === 1 && requests.posts === 1 &&
        requests.blockedWrites === 0 && successShown,
      evidence: { ...requests, submitAttempt, firstPost, secondAttempt, secondClick, pendingPosts, successShown },
    };
  });

  return { passed: checks.every(({ passed }) => passed), checks };
}
