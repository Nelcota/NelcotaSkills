import type { Locator, Page } from "playwright";
import { matchesText, readMessage, waitForFeedback, withinTimeout } from "./feedback.mts";
import type { FormPlan, Message } from "./plan.mts";
import type { Case, Probe } from "./scenario-runner.mts";
import type { SubmitAttempt } from "./scenario-outcomes.mts";

type Post = NonNullable<Awaited<ReturnType<Probe["waitForPost"]>>>;

// A control that refuses a planned value, such as text in a number input, leaves its scenario unmeasured.
export class ValueNotAccepted extends Error {
  readonly selector: string;

  constructor(selector: string) {
    super(`The control ${selector} did not accept the planned value`);
    this.name = "ValueNotAccepted";
    this.selector = selector;
  }
}

export async function fill(
  form: Locator,
  plan: FormPlan,
  invalid?: { field: string; value: string } | "empty",
) {
  for (const { selector, value } of plan.fields) {
    try {
      await form
        .locator(selector)
        .fill(invalid === "empty" ? "" : selector === invalid?.field ? invalid.value : value);
    } catch (error) {
      if (error instanceof Error && /Cannot type text into|Malformed value/.test(error.message)) {
        throw new ValueNotAccepted(selector);
      }
      throw error;
    }
  }
}

export async function readField(form: Locator, selector: string): Promise<string | null> {
  return form.locator(selector).evaluateAll((elements) => {
    const [element] = elements;
    if (elements.length !== 1) return null;
    if (
      element instanceof HTMLInputElement ||
      element instanceof HTMLTextAreaElement ||
      element instanceof HTMLSelectElement
    ) {
      return element.value;
    }
    return element instanceof HTMLElement && element.isContentEditable ? element.innerText : null;
  });
}

async function unavailableSubmit(
  submit: Locator,
): Promise<Exclude<SubmitAttempt, "clicked" | "unreachable"> | undefined> {
  const count = await submit.count();
  if (!count) return "missing";
  if (count > 1) return "ambiguous";
  if (!(await submit.isVisible())) return "hidden";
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

export async function attemptSubmit(submit: Locator): Promise<SubmitAttempt> {
  try {
    const unavailable = await unavailableSubmit(submit);
    if (unavailable) return unavailable;
    if (await submit.isDisabled()) return await clickAriaDisabled(submit);

    // Playwright scrolls the control into view and checks that it receives the click.
    // The runner releases held responses after the click and never holds a form navigation.
    await submit.click({ noWaitAfter: true });
    return "clicked";
  } catch (error) {
    if (!(error instanceof Error) || error.name !== "TimeoutError") throw error;
    return "unreachable";
  }
}

export async function inspectResponseFeedback(
  page: Page,
  post: Post,
  message: Message,
  timeout: number,
  sampleFields?: () => Promise<unknown>,
) {
  const read = () => withinTimeout(readMessage(page, message), timeout);
  const pending = await read();
  let changed = pending.visibility === "hidden";
  let shown = false;
  post.release();
  const [delivered, response] = await Promise.all([
    post.waitForDelivery(timeout),
    waitForFeedback(
      async () => {
        const sample = await read();
        if (sampleFields) await withinTimeout(sampleFields(), timeout);
        return sample;
      },
      (sample) => {
        changed ||=
          sample.visibility === "hidden" ||
          (sample.visibility === "visible" && sample.text !== pending.text);
        shown = changed && sample.visibility === "visible" && matchesText(sample, message.text);
        return shown;
      },
      timeout,
    ),
  ]);
  return {
    delivered,
    shown: delivered && shown,
    visibility: response.visibility,
    changed,
    ...(response.messageMatches > 1 && { messageMatches: response.messageMatches }),
  };
}

export function network(probe: Probe, time: number | null) {
  const totals = probe.counts();
  const afterActivation = probe.counts(time ?? Infinity);
  const unattributed = time === null ? totals : probe.unattributed();
  return {
    beforeActivation: {
      posts: totals.posts - afterActivation.posts - unattributed.posts,
      blockedWrites:
        totals.blockedWrites - afterActivation.blockedWrites - unattributed.blockedWrites,
    },
    afterActivation: { posts: afterActivation.posts, blockedWrites: afterActivation.blockedWrites },
    unattributed: { posts: unattributed.posts, blockedWrites: unattributed.blockedWrites },
  };
}

export async function observeClick({ submit, capture }: Case) {
  const unavailable = await unavailableSubmit(submit);
  return unavailable
    ? { result: unavailable, time: null }
    : await capture(submit, "click", () => attemptSubmit(submit));
}

export async function submitAndWait(scenario: Case, timeout: number) {
  const activation = await observeClick(scenario);
  const post = await scenario.probe.waitForPost(activation.time, timeout);
  return { submitAttempt: activation.result, time: activation.time, post };
}

export async function enterWhilePending({ form, page, capture }: Case, plan: FormPlan) {
  // The last single-line field is the default implicit-submit target.
  const candidates = plan.enterTarget
    ? [plan.enterTarget]
    : plan.fields.map(({ selector }) => selector).toReversed();
  let disabled: string | undefined;
  for (const selector of candidates) {
    const target = form.locator(selector);
    if ((await target.count()) !== 1 || !(await target.isVisible())) continue;
    if (
      !plan.enterTarget &&
      !(await target.evaluate(
        (element) =>
          element instanceof HTMLInputElement &&
          ["text", "search", "tel", "url", "email", "password", "number"].includes(element.type),
      ))
    )
      continue;
    // A natively disabled control cannot receive Enter, which blocks this duplicate path.
    if (await target.evaluate((element) => element.matches(":disabled"))) {
      disabled ??= selector;
      continue;
    }
    await target.focus();
    if (!(await target.evaluate((element) => element.matches(":focus")))) continue;
    const { time } = await capture(target, "keydown", () => page.keyboard.press("Enter"));
    return {
      target: selector,
      attempt: time === null ? ("unreachable" as const) : ("pressed" as const),
      time,
    };
  }
  if (disabled) return { target: disabled, attempt: "disabled" as const, time: null };
  return { target: plan.enterTarget ?? null, attempt: "unreachable" as const, time: null };
}
