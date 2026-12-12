import { setTimeout as delay } from "node:timers/promises";
import { inspectFieldError, waitForFeedback, withinTimeout } from "./feedback.mts";
import type { Field, FormPlan } from "./plan.mts";
import {
  attemptSubmit,
  enterWhilePending,
  fill,
  inspectResponseFeedback,
  network,
  observeClick,
  readField,
  submitAndWait,
} from "./scenario-actions.mts";
import {
  duplicateSubmissionStatus,
  hasWrites,
  inspectableSubmit,
  preservationStatus,
  retryStatus,
  validationStatus,
} from "./scenario-outcomes.mts";
import type { RetryOutcome } from "./scenario-outcomes.mts";
import type { Case, Probe, Scenario } from "./scenario-runner.mts";
import type { SubmissionMock } from "./submission.mts";

export function* formScenarios(plan: FormPlan): Generator<Scenario> {
  const invalidRequest: SubmissionMock = { status: 422, body: { error: "Invalid registration." } };
  const failureMock: SubmissionMock = { status: 503, body: plan.failureBody, hold: true };
  const successMock: SubmissionMock = { status: 200, body: plan.successBody, hold: true };

  yield emptySubmit(plan, invalidRequest);
  for (const field of plan.fields) {
    yield fieldMessage(plan, invalidRequest, field, "");
    for (const [index, { value, error }] of field.invalidCases.entries()) {
      yield fieldMessage(plan, invalidRequest, { ...field, error }, value, index + 1);
    }
  }
  yield preserveOnError(plan, failureMock, successMock);
  yield duplicateSubmit(plan, successMock, "click");
  yield duplicateSubmit(plan, successMock, "Enter");
}

// Writes blocked before the activation, such as page-load analytics, are reported without failing.
function writesSince(probe: Probe, baseline: { blockedWrites: number }) {
  const counts = probe.counts();
  return {
    ...counts,
    blockedWrites: counts.blockedWrites - baseline.blockedWrites,
    blockedWritesBeforeActivation: baseline.blockedWrites,
  };
}

function emptySubmit(plan: FormPlan, mock: SubmissionMock): Scenario {
  return {
    definition: {
      check: "empty-submit",
      expected: "An empty submit shows each configured field error and sends no write request.",
    },
    mock,
    verify: async ({ page, form, submit, probe }) => {
      await fill(form, plan, "empty");

      const baseline = probe.counts();
      const submitAttempt = await attemptSubmit(submit);
      const expected = new Set(plan.emptySubmitFields);
      const fields = plan.fields.filter(({ selector }) => expected.has(selector));
      const read = () => Promise.all(fields.map((field) => inspectFieldError(page, form, field)));
      if (inspectableSubmit(submitAttempt)) {
        await waitForFeedback(
          read,
          (items) => items.every(({ passed }) => passed) || hasWrites(writesSince(probe, baseline)),
          plan.timeoutMs,
        );
        await delay(plan.observationMs);
      }
      const feedback = await read();
      const requests = writesSince(probe, baseline);

      return {
        status: validationStatus(
          feedback,
          feedback.every(({ passed }) => passed),
          submitAttempt,
          hasWrites(requests),
        ),
        evidence: { ...requests, submitAttempt, expectedFields: plan.emptySubmitFields, feedback },
      };
    },
  };
}

function fieldMessage(
  plan: FormPlan,
  mock: SubmissionMock,
  field: Field,
  value: string,
  caseIndex?: number,
): Scenario {
  return {
    definition: {
      check: "field-message",
      field: field.selector,
      ...(caseIndex !== undefined && { invalidCase: caseIndex }),
      expected:
        "The invalid field shows a visible, associated error. Other fields remain valid and no write is sent.",
    },
    mock,
    verify: async ({ page, form, submit, probe }) => {
      await fill(form, plan, { field: field.selector, value });
      const baseline = probe.counts();
      const submitAttempt = await attemptSubmit(submit);
      const read = () => inspectFieldError(page, form, field);
      if (inspectableSubmit(submitAttempt)) {
        await waitForFeedback(
          read,
          ({ passed }) => passed || hasWrites(writesSince(probe, baseline)),
          plan.timeoutMs,
        );
        await delay(plan.observationMs);
      }
      const [feedback, ...otherFields] = await Promise.all([
        read(),
        ...plan.fields
          .filter(({ selector }) => selector !== field.selector)
          .map((other) => inspectFieldError(page, form, other)),
      ]);
      const unrelatedErrors = otherFields
        .filter(({ invalid, visible, textMatches }) => invalid || (visible && textMatches))
        .map(({ field }) => field);
      const requests = writesSince(probe, baseline);

      return {
        status: validationStatus(
          [feedback, ...otherFields],
          feedback.passed && !unrelatedErrors.length,
          submitAttempt,
          hasWrites(requests),
        ),
        evidence: { ...requests, submitAttempt, feedback, unrelatedErrors },
      };
    },
  };
}

function preserveOnError(
  plan: FormPlan,
  mock: SubmissionMock,
  subsequentMock: SubmissionMock,
): Scenario {
  return {
    definition: {
      check: "preserve-on-error",
      expected:
        "An HTTP 503 shows the server error, keeps the entered values, and allows a configured retry.",
    },
    mock,
    subsequentMock,
    verify: async (scenario) => {
      const { page, form, probe } = scenario;
      await fill(form, plan);
      const before = await Promise.all(
        plan.fields.map(({ selector }) => readField(form, selector)),
      );
      const { submitAttempt, time, post } = await submitAndWait(scenario, plan.timeoutMs);
      const fields: { field: string; preserved: boolean | null }[] = plan.fields.map(
        ({ selector }, index) => ({
          field: selector,
          preserved: before[index] !== null && before[index] !== undefined,
        }),
      );
      const sample = () =>
        Promise.all(
          fields.map(async (field, index) => {
            const current = await readField(form, field.field);
            field.preserved =
              field.preserved === true && current !== null && current === before[index];
          }),
        );
      const response = post
        ? await inspectResponseFeedback(page, post, plan.serverError, plan.timeoutMs, sample)
        : null;
      const errorShown = response?.shown ?? false;
      if (response?.delivered) await waitForFeedback(sample, () => false, plan.observationMs);
      else for (const field of fields) field.preserved = null;
      const requests = probe.counts();
      const traffic = network(probe, time);
      const initialStatus = preservationStatus(
        { submitAttempt, time, requests, traffic, response },
        fields.every(({ preserved }) => preserved === true),
      );
      let retry: RetryOutcome | undefined;
      if (plan.retryAfterError) {
        retry =
          initialStatus === "passed"
            ? await retrySubmission(scenario, plan, requests.posts)
            : { status: "not-executed", evidence: { reason: "recovery-preconditions-failed" } };
      }

      return {
        status: retry && retry.status !== "not-executed" ? retry.status : initialStatus,
        evidence: {
          ...requests,
          submitAttempt,
          errorShown,
          response,
          fields,
          network: traffic,
          preservationWindowMs: plan.observationMs,
          ...(retry && { retry }),
        },
      };
    },
  };
}

async function retrySubmission(
  scenario: Case,
  plan: FormPlan,
  previousPosts: number,
): Promise<RetryOutcome> {
  const { page, probe } = scenario;
  const navigations = probe.navigations() + probe.pageNavigations();
  // A redirect after the retry's response replaces the page that shows the success message.
  const navigated = () => probe.navigations() + probe.pageNavigations() > navigations;
  let outcome: Exclude<RetryOutcome, { status: "not-executed" }>;
  try {
    const { submitAttempt, time, post } = await submitAndWait(scenario, plan.timeoutMs);
    const response = post
      ? await inspectResponseFeedback(page, post, plan.success, plan.timeoutMs)
      : null;
    if (response?.delivered) await delay(plan.observationMs);
    const traffic = network(probe, time);
    const requests = probe.counts(time ?? Infinity);
    const status = retryStatus({ submitAttempt, time, requests, traffic, response }, previousPosts);
    outcome = {
      status,
      evidence: {
        submitAttempt,
        previousPosts,
        ...requests,
        response,
        ...(time !== null && { network: traffic }),
      },
    };
  } catch (error) {
    if (!navigated()) throw error;
    outcome = { status: "unmeasured", evidence: { previousPosts, ...probe.counts() } };
  }
  if (!navigated()) return outcome;
  return {
    status: "unmeasured",
    evidence: { reason: "page-navigated", observedStatus: outcome.status, ...outcome.evidence },
  };
}

function duplicateSubmit(
  plan: FormPlan,
  mock: SubmissionMock,
  trigger: "click" | "Enter",
): Scenario {
  return {
    definition: {
      check: trigger === "click" ? "duplicate-submit" : "duplicate-submit-enter",
      expected: `A second attempt by ${trigger} while the first submission is pending leaves one POST and shows success.`,
    },
    mock,
    verify: async (scenario) => {
      const { page, form, probe } = scenario;
      await fill(form, plan);
      const { submitAttempt, time, post } = await submitAndWait(scenario, plan.timeoutMs);
      const beforeSecond = probe.counts();
      // The bound covers the control's own timeout and keeps a held response from stalling the run.
      const bound = plan.timeoutMs * 2;
      const keyboard =
        post && trigger === "Enter"
          ? await withinTimeout(enterWhilePending(scenario, plan), bound)
          : null;
      const pointer =
        post && trigger === "click" ? await withinTimeout(observeClick(scenario), bound) : null;
      const secondAttempt = keyboard?.attempt ?? pointer?.result ?? "not-attempted";
      const secondClick = secondAttempt === "clicked";
      const secondTime = keyboard?.time ?? pointer?.time ?? null;
      const verified =
        secondTime !== null || secondAttempt === "disabled" || secondAttempt === "hidden";

      if (post) await delay(plan.observationMs);
      const pending = probe.counts();
      const response = post
        ? await inspectResponseFeedback(page, post, plan.success, plan.timeoutMs)
        : null;
      if (response?.delivered) await delay(plan.observationMs);

      const requests = probe.counts();
      const traffic = network(probe, time);
      const successShown = response?.shown ?? false;
      const status = duplicateSubmissionStatus(
        { submitAttempt, time, requests, traffic, response },
        Boolean(post),
        verified,
        pending.posts,
      );
      return {
        status,
        evidence: {
          ...requests,
          trigger,
          submitAttempt,
          firstPost: Boolean(post),
          secondAttempt,
          secondClick,
          ...(keyboard && { enterTarget: keyboard.target }),
          pendingPosts: pending.posts,
          successShown,
          response,
          network: {
            ...traffic,
            beforeSecondAttemptPosts: beforeSecond.posts,
            postsSinceSecondActivation: secondTime === null ? null : probe.counts(secondTime).posts,
            afterResponseReleasePosts: requests.posts - pending.posts,
            observationWindowMs: plan.observationMs,
          },
        },
      };
    },
  };
}
