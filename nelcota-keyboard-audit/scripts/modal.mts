import { join } from "node:path";
import type { Locator, Page } from "playwright";
import { inspectFocus, settleFocus, waitForFocus } from "./focus.mts";
import type { FocusEvidence } from "./focus.mts";
import type { ModalPlan } from "./plan.mts";

type Phase = "reach-opener" | "open-modal" | "initial-focus" | "tab-forward" | "tab-backward" |
  "close-modal" | "return-focus";
type Status = "passed" | "failed" | "observed";
type Step = {
  phase: Phase;
  status: Status;
  expected: string;
  focused: FocusEvidence | null;
  insideModal: boolean;
  key?: string;
  detail?: string;
  screenshot?: string;
};

async function waitForDialog(
  dialog: Locator,
  state: "visible" | "hidden",
  timeout: number,
): Promise<boolean> {
  try {
    await dialog.waitFor({ state, timeout });
    return true;
  } catch (error) {
    if (!(error instanceof Error) || error.name !== "TimeoutError") throw error;
    return false;
  }
}

export async function auditModal(
  page: Page,
  plan: ModalPlan,
  { outDir, captureFocus }: { outDir: string; captureFocus: boolean },
) {
  const steps: Step[] = [];
  const selectors = [plan.opener, plan.modal, plan.initialFocus, ...plan.tabOrder, plan.returnFocus];

  await page.evaluate((selectors) => {
    for (const selector of selectors) {
      document.querySelector(selector);
    }
  }, selectors);

  async function record(step: Step) {
    if (step.status === "failed" || (captureFocus && step.status !== "observed")) {
      const screenshot = join(outDir, `${steps.length + 1}-${step.phase}-${step.status}.png`);
      await page.screenshot({ path: screenshot });
      step.screenshot = screenshot;
    }

    steps.push(step);
  }

  const focus = (expected?: string) => inspectFocus(page, plan.modal, expected);
  const dialog = page.locator(plan.modal);

  let opener = await focus(plan.opener);

  if (opener.matchesExpected) {
    await record({ phase: "reach-opener", status: "passed", expected: plan.opener,
      focused: opener.actual, insideModal: opener.insideModal });
  }

  for (let index = 0; index < plan.maxOpenerTabs && !opener.matchesExpected; index++) {
    await page.keyboard.press("Tab");
    opener = await focus(plan.opener);
    let status: Status = "observed";

    if (opener.matchesExpected) status = "passed";
    if (!opener.matchesExpected && index === plan.maxOpenerTabs - 1) status = "failed";

    await record({
      phase: "reach-opener", key: "Tab", status, expected: plan.opener,
      focused: opener.actual, insideModal: opener.insideModal,
      ...(status === "failed" && { detail: "The opener did not receive focus within the Tab limit." }),
    });
  }

  if (!opener.matchesExpected) return { passed: false, steps };

  await page.keyboard.press("Enter");
  const opened = await waitForDialog(dialog, "visible", plan.timeoutMs);
  await settleFocus(page);
  const openingFocus = await focus();
  await record({
    phase: "open-modal", key: "Enter", status: opened ? "passed" : "failed", expected: plan.modal,
    focused: openingFocus.actual, insideModal: openingFocus.insideModal,
    ...(!opened && { detail: "The modal did not become visible." }),
  });

  if (!opened) return { passed: false, steps };

  await waitForFocus(page, plan.initialFocus, plan.timeoutMs);
  const initial = await focus(plan.initialFocus);
  const correctInitialFocus = initial.matchesExpected && initial.insideModal;
  await record({
    phase: "initial-focus", status: correctInitialFocus ? "passed" : "failed",
    expected: plan.initialFocus, focused: initial.actual, insideModal: initial.insideModal,
    ...(!correctInitialFocus && { detail: "Focus did not land on the expected element inside the modal." }),
  });

  if (!correctInitialFocus) return { passed: false, steps };

  const order = plan.tabOrder;
  const start = await page.evaluate((order) =>
    order.findIndex((selector) => document.querySelector(selector) === document.activeElement), order);

  async function tabTo(key: "Tab" | "Shift+Tab", phase: "tab-forward" | "tab-backward", expected: string) {
    await page.keyboard.press(key);
    let destination = await focus(expected);

    // A native Chromium dialog can visit browser UI at the end of its tab sequence.
    if (destination.nativeModal && destination.browserBoundary) {
      await record({
        phase, key, status: "observed", expected, focused: destination.actual, insideModal: false,
        detail: "Focus entered browser UI. Pressing the same key once checks where it returns.",
      });
      await page.keyboard.press(key);
      destination = await focus(expected);
    }

    const passed = destination.matchesExpected && destination.insideModal;
    let detail = "Focus landed on a different element inside the modal.";
    if (!destination.insideModal) detail = "Focus left the modal.";

    await record({
      phase, key, status: passed ? "passed" : "failed", expected,
      focused: destination.actual, insideModal: destination.insideModal,
      ...(!passed && { detail }),
    });

    return passed;
  }

  let current = start;

  for (let count = 0; count < order.length + Number(start < 0); count++) {
    current = (current + 1) % order.length;
    const expected = order[current];
    if (!expected) throw new Error("Missing forward Tab target");

    if (!await tabTo("Tab", "tab-forward", expected)) return { passed: false, steps };
  }

  for (let count = 0; count < order.length; count++) {
    current = (current + order.length - 1) % order.length;
    const expected = order[current];
    if (!expected) throw new Error("Missing backward Tab target");

    if (!await tabTo("Shift+Tab", "tab-backward", expected)) return { passed: false, steps };
  }

  await page.keyboard.press("Escape");
  const closed = await waitForDialog(dialog, "hidden", plan.timeoutMs);
  await settleFocus(page);
  const closingFocus = await focus();
  await record({
    phase: "close-modal", key: "Escape", status: closed ? "passed" : "failed", expected: plan.modal,
    focused: closingFocus.actual, insideModal: closingFocus.insideModal,
    ...(!closed && { detail: "The modal stayed open after Escape." }),
  });

  if (!closed) return { passed: false, steps };

  await waitForFocus(page, plan.returnFocus, plan.timeoutMs);
  const returned = await focus(plan.returnFocus);
  await record({
    phase: "return-focus", status: returned.matchesExpected ? "passed" : "failed",
    expected: plan.returnFocus, focused: returned.actual, insideModal: returned.insideModal,
    ...(!returned.matchesExpected && { detail: "Focus did not return to the expected target." }),
  });

  return { passed: returned.matchesExpected, steps };
}
