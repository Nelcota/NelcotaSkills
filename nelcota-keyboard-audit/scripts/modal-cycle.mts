import type { Page } from "playwright";
import type { createFocusProbe } from "./focus.mts";
import type { ModalReport, Phase, Status } from "./modal-report.mts";
import type { ModalPlan } from "./plan.mts";

type FocusProbe = Awaited<ReturnType<typeof createFocusProbe>>;

export async function exerciseModal(
  page: Page,
  plan: ModalPlan,
  probe: FocusProbe,
  run: 1 | 2,
  report: ModalReport,
  enterPhase: (phase: Phase) => void,
): Promise<"done" | "reopen"> {
  const record = report.recorder(page, run);
  const focus = (selector?: string) =>
    probe.evaluate(
      (probe, selector) => probe.inspect(selector === undefined ? undefined : { selector }),
      selector,
    );

  async function reachOpener() {
    // An application can render the opener after the load event.
    let opener = await probe.evaluate(
      (probe, { selector, timeout }) => probe.waitForTarget(selector, timeout),
      { selector: plan.opener, timeout: plan.timeoutMs },
    );
    if (opener.targetMatches !== 1) {
      await record({
        phase: "reach-opener",
        status: "failed",
        expected: plan.opener,
        focused: opener.actual,
        insideModal: opener.insideModal,
        detail: `The opener selector matched ${opener.targetMatches} elements.`,
      });
      return null;
    }
    if (opener.matchesExpected && !opener.frameFocused) {
      await record({
        phase: "reach-opener",
        status: "passed",
        expected: plan.opener,
        focused: opener.actual,
        insideModal: opener.insideModal,
      });
    } else {
      for (let index = 0; index < plan.maxOpenerTabs; index++) {
        await page.keyboard.press("Tab");
        opener = await focus(plan.opener);
        let status: Status = "observed";
        if (opener.matchesExpected) status = opener.frameFocused ? "unmeasured" : "passed";
        else if (index === plan.maxOpenerTabs - 1) status = "failed";
        await record({
          phase: "reach-opener",
          key: "Tab",
          status,
          expected: plan.opener,
          focused: opener.actual,
          insideModal: opener.insideModal,
          ...(status === "failed" && {
            detail: "The opener did not receive focus within the Tab limit.",
          }),
          ...(status === "unmeasured" && { detail: "The opener's focus is inside a frame." }),
        });
        if (status !== "observed") break;
      }
    }
    if (!opener.matchesExpected || opener.frameFocused || !opener.actual) return null;
    return opener.actual.identity;
  }

  async function openModal() {
    enterPhase("open-modal");
    const before = await focus();
    if (before.modalVisible || before.nativeDialogOpen || before.modalMatches > 1) {
      await record({
        phase: "open-modal",
        status: "failed",
        expected: plan.modal,
        focused: before.actual,
        insideModal: before.insideModal,
        detail:
          before.modalMatches > 1
            ? "The modal selector is ambiguous before Enter."
            : "The modal was already open before Enter.",
      });
      return false;
    }
    await page.keyboard.press("Enter");
    const opening = await probe.evaluate(
      (probe, timeout) => probe.waitForModal(true, timeout),
      plan.timeoutMs,
    );
    const opened = opening.modalVisible && (!opening.nativeDialog || opening.nativeModal);
    await record({
      phase: "open-modal",
      key: "Enter",
      status: opened ? "passed" : "failed",
      expected: plan.modal,
      focused: opening.actual,
      insideModal: opening.insideModal,
      ...(!opened && {
        detail:
          opening.modalMatches > 1
            ? `The modal selector matched ${opening.modalMatches} elements.`
            : "Enter did not open a unique visible modal.",
      }),
    });
    return opened;
  }

  async function verifyTargets() {
    enterPhase("initial-focus");
    const initial = await probe.evaluate(
      (probe, { selector, timeout, stableMs }) => probe.waitForInitial(selector, timeout, stableMs),
      { selector: plan.initialFocus, timeout: plan.timeoutMs, stableMs: plan.initialFocusStableMs },
    );
    const inventory = await probe.evaluate(
      (probe, selectors) => probe.scan(selectors),
      plan.tabOrder,
    );
    report.inventories.push({ run, candidates: inventory.candidates });
    const correctInitial = initial.stable;
    await record({
      phase: "initial-focus",
      status: correctInitial ? "passed" : initial.frameFocused ? "unmeasured" : "failed",
      expected: plan.initialFocus,
      focused: initial.moved ?? initial.actual,
      insideModal: initial.moved ? initial.movedInsideModal : initial.insideModal,
      ...(initial.frameFocused && { detail: "The initial focus is inside an uninspected frame." }),
      ...(!correctInitial &&
        !initial.frameFocused && {
          detail: initial.landed
            ? "Focus left the initial target during the stabilization window."
            : "Focus did not land on the expected element inside the modal.",
        }),
    });
    if (!correctInitial) return null;

    enterPhase("tab-targets");
    const identities = new Set<number>();
    for (const target of inventory.targets) {
      const { selector, matches, identity } = target;
      const problem =
        matches !== 1 || identity === null
          ? `The selector matched ${matches} elements.`
          : !target.insideModal
            ? "The expected tab stop is outside the modal."
            : identities.has(identity)
              ? "Two tab-order selectors refer to the same element."
              : undefined;
      if (problem !== undefined) {
        await record({
          phase: "tab-targets",
          status: "failed",
          expected: selector,
          focused: initial.actual,
          insideModal: initial.insideModal,
          detail: problem,
        });
        return null;
      }
      if (identity !== null) identities.add(identity);
    }
    await record({
      phase: "tab-targets",
      status: "passed",
      expected: plan.tabOrder.join(", "),
      focused: initial.actual,
      insideModal: initial.insideModal,
    });

    const order = inventory.targets;
    const start = order.findIndex(({ identity }) => identity === initial.actual?.identity);
    return { order, start };
  }

  async function cycle(
    key: "Tab" | "Shift+Tab",
    targets: NonNullable<Awaited<ReturnType<typeof verifyTargets>>>,
  ) {
    const { order, start } = targets;
    const staticStart = start < 0;
    const forward = key === "Tab";
    const phase = forward ? "tab-forward" : "tab-backward";
    enterPhase(phase);
    let current = staticStart && !forward ? 0 : start;
    // A native modal dialog meets the browser UI once per cycle, wherever the plan's cycle starts.
    // The first press from an initial focus outside the sequence can meet it once more.
    let boundaryVisited = false;
    for (let count = 0; count < order.length + Number(staticStart); count++) {
      current = (current + (forward ? 1 : order.length - 1)) % order.length;
      const target = order[current];
      if (!target || target.identity === null) throw new Error("Missing verified tab target");
      const expected = { selector: target.selector, identity: target.identity };
      const press = async () => {
        await probe.evaluate((probe) => probe.startRecording());
        await page.keyboard.press(key);
        return probe.evaluate(
          (probe, { expected, timeout }) => probe.waitForTab(expected, timeout),
          { expected, timeout: plan.tabTimeoutMs },
        );
      };
      let destination = await press();

      if (
        !boundaryVisited &&
        (destination.nativeModalEdge || destination.inertIsolated) &&
        destination.browserBoundary &&
        !destination.escaped &&
        !destination.frameFocused
      ) {
        boundaryVisited = true;
        await record({
          phase,
          key,
          status: "observed",
          expected: target.selector,
          focused: destination.actual,
          insideModal: false,
          browserBoundary: true,
          detail: `Focus entered browser UI at the boundary of ${
            destination.nativeModalEdge
              ? "a native modal dialog"
              : "a modal that makes the rest of the page inert"
          }. Repeating the key checks re-entry.`,
        });
        destination = await press();
      }

      if (destination.focusGuard) {
        await record({
          phase,
          key,
          status: "observed",
          expected: target.selector,
          focused: destination.focusGuard,
          insideModal: false,
          focusGuard: true,
          detail:
            "Focus passed through an empty focus guard outside the modal, which returned it to the expected stop.",
        });
      }

      const status = destination.escaped
        ? "failed"
        : destination.frameFocused
          ? "unmeasured"
          : destination.matchesExpected && destination.insideModal && destination.modalVisible
            ? "passed"
            : "failed";
      const detail = destination.escaped
        ? "Focus left the modal during the key transition."
        : destination.frameFocused
          ? "Focus entered an uninspected frame."
          : destination.targetReplaced
            ? "The expected tab stop was replaced during the cycle."
            : destination.browserBoundary &&
                !destination.nativeModalEdge &&
                !destination.inertIsolated
              ? "Focus reached the browser UI from a modal whose surroundings are not inert."
              : !destination.insideModal
                ? "Focus left the modal."
                : !destination.modalVisible
                  ? "The modal closed during Tab navigation."
                  : "Focus landed on a different element inside the modal.";
      await record({
        phase,
        key,
        status,
        expected: target.selector,
        focused: destination.escaped ?? destination.actual,
        insideModal: !destination.escaped && destination.insideModal,
        ...(destination.browserBoundary && { browserBoundary: true }),
        ...(status !== "passed" && { detail }),
      });
      if (status !== "passed") return false;
      if (staticStart && count === 0) boundaryVisited = false;
    }
    return true;
  }

  async function closeModal() {
    enterPhase("close-modal");
    await probe.evaluate((probe) => probe.startRecording());
    await page.keyboard.press("Escape");
    const closing = await probe.evaluate(
      (probe, timeout) => probe.waitForModal(false, timeout),
      plan.timeoutMs,
    );
    const closed = closing.modalMatches < 2 && !closing.modalVisible && !closing.nativeDialogOpen;
    await record({
      phase: "close-modal",
      key: "Escape",
      status: closed ? "passed" : "failed",
      expected: plan.modal,
      focused: closing.actual,
      insideModal: closing.insideModal,
      ...(!closed && { detail: "Escape did not close the modal." }),
    });
    return closed;
  }

  async function verifyReturn(openerIdentity: number) {
    enterPhase("return-focus");
    const returnTarget = {
      selector: plan.returnFocus,
      ...(plan.returnToOpener && { identity: openerIdentity }),
    };
    const returned = await probe.evaluate(
      (probe, options) => probe.waitForReturn(options.target, options.timeout, options.stableMs),
      { target: returnTarget, timeout: plan.timeoutMs, stableMs: plan.returnFocusStableMs },
    );
    const stable = returned.stable && !returned.frameFocused;
    const detail = returned.frameFocused
      ? "The return focus is inside an uninspected frame."
      : returned.targetReplaced
        ? "The return selector matched a replacement for the original opener."
        : returned.moved
          ? "Focus left the return target during the stabilization window."
          : "Focus did not stabilize on the expected target outside the closed modal.";
    await record({
      phase: "return-focus",
      status: stable ? "passed" : returned.frameFocused ? "unmeasured" : "failed",
      expected: plan.returnFocus,
      focused: returned.moved ?? returned.actual,
      insideModal: returned.insideModal,
      ...(!stable && { detail }),
    });
  }

  const opener = await reachOpener();
  if (opener === null || !(await openModal())) return "done";
  const targets = await verifyTargets();
  if (!targets) return "done";
  if (run === 1) {
    const reopen = targets.start < 0;
    if (reopen) report.planReopen();
    if (!(await cycle("Tab", targets))) return "done";
    if (reopen) return "reopen";
  }
  if ((await cycle("Shift+Tab", targets)) && (await closeModal())) await verifyReturn(opener);
  return "done";
}
