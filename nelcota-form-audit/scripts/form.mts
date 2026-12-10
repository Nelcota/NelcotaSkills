import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type { Browser, Locator, Page } from "playwright";
import { inspectFieldError, matchesText, readMessage, waitForFeedback } from "./feedback.mts";
import type { FormPlan, Message } from "./plan.mts";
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

async function clickAriaDisabled(submit: Locator): Promise<SubmitAttempt> {
  await submit.scrollIntoViewIfNeeded();
  const point = await submit.evaluate((element) => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    const x = (Math.max(0, left) + Math.min(innerWidth, right)) / 2;
    const y = (Math.max(0, top) + Math.min(innerHeight, bottom)) / 2;
    if (element.matches(":disabled")) return "disabled" as const;

    // Hit testing avoids clicking an overlay when Playwright's enabled check is bypassed.
    let hit = document.elementFromPoint(x, y);
    while (hit) {
      if (element.contains(hit)) return { x, y };
      const nested = hit.shadowRoot?.elementFromPoint(x, y);
      if (!nested || nested === hit) break;
      hit = nested;
    }
    return null;
  });
  if (point === "disabled") return point;
  if (!point) return "unreachable";
  await submit.page().mouse.click(point.x, point.y);
  return "clicked";
}

async function attemptSubmit(submit: Locator): Promise<SubmitAttempt> {
  try {
    const unavailable = await unavailableSubmit(submit);
    if (unavailable) return unavailable;
    if (await submit.isDisabled()) return await clickAriaDisabled(submit);

    // Playwright scrolls the control into view and checks that it receives the click.
    // The runner releases held responses after the click, including for form navigations.
    await submit.click({ noWaitAfter: true });
    return "clicked";
  } catch (error) {
    if (!(error instanceof Error) || error.name !== "TimeoutError") throw error;
    return "unreachable";
  }
}

async function inspectResponseFeedback(page: Page, probe: Probe, message: Message, timeout: number) {
  const read = () => readMessage(page, message);
  const pending = await read();
  probe.release();

  const delivered = await probe.waitForDelivery(timeout);
  const isNewFeedback = (sample: typeof pending) =>
    sample.visibility === "visible" && matchesText(sample.text, message.text) &&
    (pending.visibility === "hidden" || (pending.visibility === "visible" && sample.text !== pending.text));
  const response = delivered ? await waitForFeedback(read, isNewFeedback, timeout) : pending;
  return { delivered, shown: delivered && isNewFeedback(response), visibility: response.visibility };
}

export async function auditForm(browser: Browser, url: URL, plan: FormPlan, outDir: string) {
  const checks: Check[] = [];
  const endpoint = new URL(plan.endpoint, url);
  const invalidRequest: SubmissionMock = { status: 422, body: { error: "Invalid registration." } };

  async function run(mock: SubmissionMock, verify: (scenario: Case) => Promise<Check>) {
    const context = await browser.newContext({ serviceWorkers: "block" });
    const probe = await interceptSubmissions(context, endpoint, mock, plan.expectedJson);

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
    const canInspectFeedback = submitAttempt === "clicked" || submitAttempt === "disabled";
    const read = () => Promise.all(plan.fields.map((field) => inspectFieldError(page, form, field)));
    const feedback = canInspectFeedback
      ? await waitForFeedback(read, (items) => items.some(({ passed }) => passed), plan.timeoutMs)
      : await read();
    if (canInspectFeedback) await delay(plan.observationMs);
    const requests = probe.counts();

    return {
      check: "empty-submit",
      expected: "An empty submit shows field feedback and sends no POST.",
      passed: canInspectFeedback &&
        requests.posts === 0 && requests.blockedWrites === 0 && feedback.some(({ passed }) => passed),
      evidence: { ...requests, submitAttempt, feedback },
    };
  });

  for (const field of plan.fields) {
    await run(invalidRequest, async ({ page, form, submit, probe }) => {
      await fill(form, plan, field.selector);
      const submitAttempt = await attemptSubmit(submit);

      const canInspectFeedback = submitAttempt === "clicked" || submitAttempt === "disabled";
      const read = () => inspectFieldError(page, form, field);
      const feedback = canInspectFeedback
        ? await waitForFeedback(read, ({ passed }) => passed, plan.timeoutMs)
        : await read();
      if (canInspectFeedback) await delay(plan.observationMs);
      const requests = probe.counts();

      return {
        check: "field-message",
        expected: "The empty required field has a visible, associated error and sends no POST.",
        passed: canInspectFeedback && feedback.passed &&
          requests.posts === 0 && requests.blockedWrites === 0,
        evidence: { ...requests, submitAttempt, feedback },
      };
    });
  }

  await run({ status: 503, body: plan.failureBody, hold: true }, async ({ page, form, submit, probe }) => {
    await fill(form, plan);
    const before = await Promise.all(plan.fields.map(({ selector }) => readField(form, selector)));
    const submitAttempt = await attemptSubmit(submit);
    const firstPost = submitAttempt === "clicked" && await probe.waitForFirst(plan.timeoutMs);
    const response = firstPost ? await inspectResponseFeedback(page, probe, plan.serverError, plan.timeoutMs) : null;
    const errorShown = response?.shown ?? false;
    const fields = await Promise.all(plan.fields.map(async ({ selector }, index) => {
      const after = await readField(form, selector);
      return { field: selector, preserved: after !== null && after === before[index] };
    }));
    const requests = probe.counts();

    return {
      check: "preserve-on-error",
      expected: "An HTTP 503 shows the server error and preserves the values already entered.",
      passed: requests.posts === 1 && requests.blockedWrites === 0 &&
        requests.jsonChecks?.every(({ passed }) => passed) !== false &&
        errorShown && fields.every(({ preserved }) => preserved),
      evidence: { ...requests, submitAttempt, errorShown, response, fields },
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
    const response = firstPost ? await inspectResponseFeedback(page, probe, plan.success, plan.timeoutMs) : null;
    const successShown = response?.shown ?? false;
    if (successShown) await delay(plan.observationMs);

    const requests = probe.counts();

    return {
      check: "duplicate-submit",
      expected: "A second attempt during a pending submission leaves a single POST and shows success.",
      passed: firstPost && verified && pendingPosts === 1 && requests.posts === 1 &&
        requests.blockedWrites === 0 && requests.jsonChecks?.every(({ passed }) => passed) !== false && successShown,
      evidence: { ...requests, submitAttempt, firstPost, secondAttempt, secondClick, pendingPosts, successShown, response },
    };
  });

  return { passed: checks.every(({ passed }) => passed), checks };
}
