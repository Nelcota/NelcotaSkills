import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type { Browser, Locator, Page } from "playwright";
import { inspectFieldError, matchesText, readMessage, waitForFeedback } from "./feedback.mts";
import type { Field, FormPlan, Message } from "./plan.mts";
import { captureActivations, interceptSubmissions } from "./submission.mts";
import type { SubmissionMock } from "./submission.mts";

type Probe = Awaited<ReturnType<typeof interceptSubmissions>>;
type Post = NonNullable<Awaited<ReturnType<Probe["waitForPost"]>>>;
type Capture = Awaited<ReturnType<typeof captureActivations>>;
type Case = {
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
type Status = "passed" | "failed" | "unmeasured" | "manual-review" | "not-executed";
type Outcome = { status: Status; evidence: Record<string, unknown> };
type Check = Definition & Outcome & {
  passed: boolean;
  screenshot?: string;
};
type SubmitAttempt = "clicked" | "disabled" | "hidden" | "missing" | "ambiguous" | "unreachable";

async function fill(form: Locator, plan: FormPlan, invalid?: { field: string; value: string } | "empty") {
  for (const { selector, value } of plan.fields) {
    await form.locator(selector).fill(invalid === "empty" ? "" : selector === invalid?.field ? invalid.value : value);
  }
}

async function readField(form: Locator, selector: string): Promise<string | null> {
  return form.locator(selector).evaluateAll((elements) => {
    const [element] = elements;
    return elements.length === 1 &&
      (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement)
      ? element.value : null;
  });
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

async function inspectResponseFeedback(
  page: Page, post: Post, message: Message, timeout: number, sampleFields?: () => Promise<unknown>,
) {
  const read = () => readMessage(page, message);
  const pending = await read();
  let changed = pending.visibility === "hidden";
  let shown = false;
  post.release();
  const [delivered, response] = await Promise.all([
    post.waitForDelivery(timeout),
    waitForFeedback(async () => {
      const sample = await read();
      await sampleFields?.();
      return sample;
    }, (sample) => {
      changed ||= sample.visibility === "hidden" || (sample.visibility === "visible" && sample.text !== pending.text);
      shown = changed && sample.visibility === "visible" && matchesText(sample.text, message.text);
      return shown;
    }, timeout),
  ]);
  return { delivered, shown: delivered && shown, visibility: response.visibility, changed,
    ...(response.messageMatches > 1 && { messageMatches: response.messageMatches }) };
}

export async function auditForm(browser: Browser, url: URL, plan: FormPlan, outDir: string) {
  const checks: Check[] = [];
  const endpoint = new URL(plan.endpoint, url);
  const invalidRequest: SubmissionMock = { status: 422, body: { error: "Invalid registration." } };
  const failureMock: SubmissionMock = { status: 503, body: plan.failureBody, hold: true };
  const successMock: SubmissionMock = { status: 200, body: plan.successBody, hold: true };

  async function run(
    definition: Definition,
    mock: SubmissionMock,
    verify: (scenario: Case) => Promise<Outcome>,
    subsequentMock?: SubmissionMock,
  ) {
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

      if (!result.passed) {
        const screenshot = join(outDir, `${checks.length + 1}-${result.check}.png`);
        try {
          await page.screenshot({ path: screenshot, timeout: 3000 });
          checks.push({ ...result, screenshot });
          return;
        } catch {
          result.evidence.screenshotUnavailable = true;
        }
      }
      checks.push(result);
    } finally {
      probe?.release();
      await context.close();
    }
  }

  function network(probe: Probe, time: number | null) {
    const totals = probe.counts();
    const afterActivation = probe.counts(time ?? Infinity);
    const unattributed = time === null ? totals : probe.unattributed();
    return {
      beforeActivation: { posts: totals.posts - afterActivation.posts - unattributed.posts,
        blockedWrites: totals.blockedWrites - afterActivation.blockedWrites - unattributed.blockedWrites },
      afterActivation: { posts: afterActivation.posts, blockedWrites: afterActivation.blockedWrites },
      unattributed: { posts: unattributed.posts, blockedWrites: unattributed.blockedWrites },
    };
  }

  async function observeClick({ submit, capture }: Case) {
    const unavailable = await unavailableSubmit(submit);
    return unavailable ? { result: unavailable, time: null } :
      await capture(submit, "click", () => attemptSubmit(submit));
  }

  async function submitAndWait(scenario: Case) {
    const activation = await observeClick(scenario);
    const post = await scenario.probe.waitForPost(activation.time, plan.timeoutMs);
    return { submitAttempt: activation.result, time: activation.time, post };
  }

  const inspectableSubmit = (attempt: SubmitAttempt) => attempt === "clicked" || attempt === "disabled";
  const hasWrites = (counts: ReturnType<Probe["counts"]>) => counts.posts > 0 || counts.blockedWrites > 0;
  const payloadValid = (counts: ReturnType<Probe["counts"]>) =>
    counts.jsonChecks?.every(({ passed }) => passed) !== false;
  type Feedback = Awaited<ReturnType<typeof inspectFieldError>>;
  function validationStatus(items: Feedback[], valid: boolean, submitAttempt: SubmitAttempt, writes: boolean): Status {
    if (writes) return "failed";
    if (!inspectableSubmit(submitAttempt) || items.some((item) => item.controlMatches !== undefined ||
      item.messageMatches !== undefined)) return "unmeasured";
    if (items.some((item) => item.visibility === "manual-review")) return "manual-review";
    return valid ? "passed" : "failed";
  }

  await run({
    check: "empty-submit",
    expected: "An empty submit shows each configured field error and sends no write request.",
  }, invalidRequest, async ({ page, form, submit, probe }) => {
    await fill(form, plan, "empty");

    const submitAttempt = await attemptSubmit(submit);
    const expected = new Set(plan.emptySubmitFields);
    const fields = plan.fields.filter(({ selector }) => expected.has(selector));
    const read = () => Promise.all(fields.map((field) => inspectFieldError(page, form, field)));
    if (inspectableSubmit(submitAttempt)) {
      await waitForFeedback(read, (items) => items.every(({ passed }) => passed) || hasWrites(probe.counts()),
        plan.timeoutMs);
      await delay(plan.observationMs);
    }
    const feedback = await read();
    const requests = probe.counts();

    return {
      status: validationStatus(feedback, feedback.every(({ passed }) => passed), submitAttempt, hasWrites(requests)),
      evidence: { ...requests, submitAttempt, expectedFields: plan.emptySubmitFields, feedback },
    };
  });

  async function validateField(field: Field, value: string, caseIndex?: number) {
    await run({
      check: "field-message", field: field.selector, ...(caseIndex !== undefined && { invalidCase: caseIndex }),
      expected: "The invalid field shows a visible, associated error. Other fields remain valid and no write is sent.",
    }, invalidRequest, async ({ page, form, submit, probe }) => {
      await fill(form, plan, { field: field.selector, value });
      const submitAttempt = await attemptSubmit(submit);
      const read = () => inspectFieldError(page, form, field);
      if (inspectableSubmit(submitAttempt)) {
        await waitForFeedback(read, ({ passed }) => passed || hasWrites(probe.counts()), plan.timeoutMs);
        await delay(plan.observationMs);
      }
      const [feedback, ...otherFields] = await Promise.all([
        read(), ...plan.fields.filter(({ selector }) => selector !== field.selector)
          .map((other) => inspectFieldError(page, form, other)),
      ]);
      const unrelatedErrors = otherFields.filter(({ invalid, visible, textMatches }) => invalid || (visible && textMatches))
        .map(({ field }) => field);
      const requests = probe.counts();

      return {
        status: validationStatus([feedback, ...otherFields], feedback.passed && !unrelatedErrors.length,
          submitAttempt, hasWrites(requests)),
        evidence: { ...requests, submitAttempt, feedback, unrelatedErrors },
      };
    });
  }

  for (const field of plan.fields) {
    await validateField(field, "");
    for (const [index, { value, error }] of field.invalidCases.entries()) {
      await validateField({ ...field, error }, value, index + 1);
    }
  }

  await run({
    check: "preserve-on-error",
    expected: "An HTTP 503 shows the server error, keeps the entered values, and allows a configured retry.",
  }, failureMock, async (scenario) => {
    const { page, form, probe } = scenario;
    await fill(form, plan);
    const before = await Promise.all(plan.fields.map(({ selector }) => readField(form, selector)));
    const { submitAttempt, time, post } = await submitAndWait(scenario);
    const fields: { field: string; preserved: boolean | null }[] = plan.fields.map(({ selector }, index) => ({
      field: selector, preserved: before[index] !== null && before[index] !== undefined,
    }));
    const sample = () => Promise.all(fields.map(async (field, index) => {
      const current = await readField(form, field.field);
      field.preserved = field.preserved === true && current !== null && current === before[index];
    }));
    const response = post ? await inspectResponseFeedback(page, post, plan.serverError, plan.timeoutMs, sample) : null;
    const errorShown = response?.shown ?? false;
    if (response?.delivered) await waitForFeedback(sample, () => false, plan.observationMs);
    else for (const field of fields) field.preserved = null;
    const requests = probe.counts();
    const traffic = network(probe, time);
    const protocolPassed = requests.posts === 1 && !requests.blockedWrites &&
      traffic.beforeActivation.posts === 0 && payloadValid(requests);
    const initialStatus: Status = requests.posts > 1 || requests.blockedWrites || traffic.beforeActivation.posts
      ? "failed" : submitAttempt !== "clicked" || time === null || traffic.unattributed.posts || response?.messageMatches ||
        response?.delivered === false
      ? "unmeasured" : response?.visibility === "manual-review" ? "manual-review" :
        protocolPassed && errorShown && fields.every(({ preserved }) => preserved) ? "passed" : "failed";
    let retry: Outcome | undefined;
    if (plan.retryAfterError) {
      retry = initialStatus === "passed"
        ? await retrySubmission(scenario, requests.posts)
        : { status: "not-executed", evidence: { reason: "recovery-preconditions-failed" } };
    }

    return {
      status: retry && retry.status !== "not-executed" ? retry.status : initialStatus,
      evidence: { ...requests, submitAttempt, errorShown, response, fields, network: traffic,
        preservationWindowMs: plan.observationMs, ...(retry && { retry }) },
    };
  }, successMock);

  async function retrySubmission(scenario: Case, previousPosts: number): Promise<Outcome> {
    const { page, probe } = scenario;
    const { submitAttempt, time, post } = await submitAndWait(scenario);
    const response = post ? await inspectResponseFeedback(page, post, plan.success, plan.timeoutMs) : null;
    if (response?.delivered) await delay(plan.observationMs);
    const traffic = network(probe, time);
    const requests = probe.counts(time ?? Infinity);
    const passed = traffic.beforeActivation.posts === previousPosts && requests.posts === 1 &&
      !probe.counts().blockedWrites && payloadValid(requests) && response?.shown;
    const status = response?.messageMatches || response?.delivered === false ||
        (time !== null && traffic.unattributed.posts) ||
        (submitAttempt === "clicked" && time === null) ||
        ["missing", "ambiguous", "unreachable"].includes(submitAttempt)
      ? "unmeasured" : response?.visibility === "manual-review" ? "manual-review" :
        passed ? "passed" : "failed";
    return { status, evidence: { submitAttempt, previousPosts, ...requests, response,
      ...(time !== null && { network: traffic }) } };
  }

  async function enterWhilePending({ form, page, capture }: Case) {
    // The last single-line field is the default implicit-submit target.
    const candidates = plan.enterTarget ? [plan.enterTarget] : plan.fields.map(({ selector }) => selector).toReversed();
    for (const selector of candidates) {
      const target = form.locator(selector);
      if (await target.count() !== 1 || !await target.isVisible() || await target.isDisabled()) continue;
      if (!plan.enterTarget && !await target.evaluate((element) => element instanceof HTMLInputElement &&
        ["text", "search", "tel", "url", "email", "password", "number"].includes(element.type))) continue;
      await target.focus();
      if (!await target.evaluate((element) => element.matches(":focus"))) continue;
      const { time } = await capture(target, "keydown", () => page.keyboard.press("Enter"));
      return { target: selector, attempt: time === null ? "unreachable" as const : "pressed" as const, time };
    }
    return { target: plan.enterTarget ?? null, attempt: "unreachable" as const, time: null };
  }

  for (const trigger of ["click", "Enter"] as const) {
    await run({
      check: trigger === "click" ? "duplicate-submit" : "duplicate-submit-enter",
      expected: `A second attempt by ${trigger} while the first submission is pending leaves one POST and shows success.`,
    }, successMock, async (scenario) => {
      const { page, form, probe } = scenario;
      await fill(form, plan);
      const { submitAttempt, time, post } = await submitAndWait(scenario);
      const beforeSecond = probe.counts();
      const keyboard = post && trigger === "Enter" ? await enterWhilePending(scenario) : null;
      const pointer = post && trigger === "click" ? await observeClick(scenario) : null;
      const secondAttempt = keyboard?.attempt ?? pointer?.result ?? "not-attempted";
      const secondClick = secondAttempt === "clicked";
      const secondTime = keyboard?.time ?? pointer?.time ?? null;
      const verified = secondTime !== null || secondAttempt === "disabled" || secondAttempt === "hidden";

      if (post) await delay(plan.observationMs);
      const pending = probe.counts();
      const response = post ? await inspectResponseFeedback(page, post, plan.success, plan.timeoutMs) : null;
      if (response?.delivered) await delay(plan.observationMs);

      const requests = probe.counts();
      const traffic = network(probe, time);
      const successShown = response?.shown ?? false;
      const unexpectedWrites = requests.posts > 1 || requests.blockedWrites > 0 || traffic.beforeActivation.posts > 0;
      const pass = Boolean(post && verified && pending.posts === 1 && requests.posts === 1 &&
        payloadValid(requests) && successShown);
      const status = unexpectedWrites ? "failed" :
        submitAttempt !== "clicked" || time === null || traffic.unattributed.posts || (post && !verified) ||
          response?.messageMatches || response?.delivered === false
          ? "unmeasured" : response?.visibility === "manual-review" ? "manual-review" : pass ? "passed" : "failed";
      return {
        status,
        evidence: { ...requests, trigger, submitAttempt, firstPost: Boolean(post), secondAttempt, secondClick,
          ...(keyboard && { enterTarget: keyboard.target }), pendingPosts: pending.posts, successShown, response,
          network: { ...traffic, beforeSecondAttemptPosts: beforeSecond.posts,
            postsSinceSecondActivation: secondTime === null ? null : probe.counts(secondTime).posts,
            afterResponseReleasePosts: requests.posts - pending.posts, observationWindowMs: plan.observationMs },
        },
      };
    });
  }

  const count = (status: Status) => checks.filter((check) => check.status === status).length;
  const passed = checks.every(({ passed }) => passed);
  return {
    passed, checks,
    coverage: {
      status: count("failed") > 0 ? "failed" : passed ? "measured" : "partial",
      planned: checks.length, passed: count("passed"), failed: count("failed"),
      unmeasured: count("unmeasured"), manualReview: count("manual-review"), notExecuted: count("not-executed"),
      retryAfterError: plan.retryAfterError
        ? (checks.find(({ check }) => check === "preserve-on-error")?.evidence.retry as Outcome | undefined)?.status ??
          "not-executed"
        : "not-planned",
      timeoutMs: plan.timeoutMs, observationWindowMs: plan.observationMs,
    },
  };
}
