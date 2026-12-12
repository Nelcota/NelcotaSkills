import { join } from "node:path";
import type { Page } from "playwright";
import { createFocusProbe } from "./focus.mts";
import type { FocusCandidate, FocusEvidence } from "./focus.mts";
import type { ModalPlan } from "./plan.mts";

const phases = ["reach-opener", "open-modal", "initial-focus", "tab-targets", "tab-forward", "tab-backward",
  "close-modal", "return-focus"] as const;
type Phase = typeof phases[number];
type Status = "passed" | "failed" | "observed" | "unmeasured";
type Step = {
  run: number;
  phase: Phase;
  status: Status;
  expected: string;
  focused: FocusEvidence | null;
  insideModal: boolean;
  key?: string;
  detail?: string;
  browserBoundary?: true;
  focusGuard?: true;
  screenshot?: string;
};

export async function auditModal(
  page: Page,
  plan: ModalPlan,
  { outDir, captureFocus }: { outDir: string; captureFocus: boolean },
) {
  const steps: Step[] = [];
  const inventories: { run: number; candidates: FocusCandidate[] }[] = [];
  const planned: Record<Phase, number> = {
    "reach-opener": 1, "open-modal": 1, "initial-focus": 1, "tab-targets": 1,
    "tab-forward": plan.tabOrder.length, "tab-backward": plan.tabOrder.length,
    "close-modal": 1, "return-focus": 1,
  };
  const url = page.url();
  // A navigation request starts only a cross-document navigation, unlike pushState or a hash update.
  // An error is attributed to navigation only when the audited document was actually replaced.
  const marker = "__nelcotaKeyboardAuditDocument";
  let activePhase: Phase = "reach-opener";
  let crossDocument: Phase | undefined;

  async function runCycle(page: Page, run: 1 | 2): Promise<"done" | "reopen"> {
    activePhase = "reach-opener";
    const navigations: Phase[] = [];
    page.on("request", (request) => {
      if (request.isNavigationRequest() && request.frame() === page.mainFrame()) navigations.push(activePhase);
    });
    await page.evaluate((marker) => {
      Object.defineProperty(globalThis, marker, { value: true, configurable: true });
    }, marker);
    const probe = await createFocusProbe(page, plan.modal);
    const record = async (step: Omit<Step, "run">) => {
      if (step.status === "failed" || step.status === "unmeasured" ||
          (captureFocus && step.status === "passed")) {
        const screenshot = join(outDir, `${steps.length + 1}-${step.phase}-${step.status}.png`);
        await page.screenshot({ path: screenshot });
        step.screenshot = screenshot;
      }
      steps.push({ ...step, run });
    };
    const focus = (selector?: string) => probe.evaluate((probe, selector) =>
      probe.inspect(selector === undefined ? undefined : { selector }), selector);

    try {
      // An application can render the opener after the load event.
      let opener = await probe.evaluate((probe, { selector, timeout }) => probe.waitForTarget(selector, timeout),
        { selector: plan.opener, timeout: plan.timeoutMs });
      if (opener.targetMatches !== 1) {
        await record({ phase: "reach-opener", status: "failed", expected: plan.opener,
          focused: opener.actual, insideModal: opener.insideModal,
          detail: `The opener selector matched ${opener.targetMatches} elements.` });
        return "done";
      }
      if (opener.matchesExpected && !opener.frameFocused) {
        await record({ phase: "reach-opener", status: "passed", expected: plan.opener,
          focused: opener.actual, insideModal: opener.insideModal });
      } else {
        for (let index = 0; index < plan.maxOpenerTabs; index++) {
          await page.keyboard.press("Tab");
          opener = await focus(plan.opener);
          let status: Status = "observed";
          if (opener.matchesExpected) status = opener.frameFocused ? "unmeasured" : "passed";
          else if (index === plan.maxOpenerTabs - 1) status = "failed";
          await record({ phase: "reach-opener", key: "Tab", status, expected: plan.opener,
            focused: opener.actual, insideModal: opener.insideModal,
            ...(status === "failed" && { detail: "The opener did not receive focus within the Tab limit." }),
            ...(status === "unmeasured" && { detail: "The opener's focus is inside a frame." }),
          });
          if (status !== "observed") break;
        }
      }
      if (!opener.matchesExpected || opener.frameFocused || !opener.actual) return "done";
      const openerIdentity = opener.actual.identity;

      const before = await focus();
      if (before.modalVisible || before.nativeDialogOpen || before.modalMatches > 1) {
        await record({ phase: "open-modal", status: "failed", expected: plan.modal,
          focused: before.actual, insideModal: before.insideModal,
          detail: before.modalMatches > 1 ? "The modal selector is ambiguous before Enter." :
            "The modal was already open before Enter.",
        });
        return "done";
      }
      activePhase = "open-modal";
      await page.keyboard.press("Enter");
      const opening = await probe.evaluate((probe, timeout) => probe.waitForModal(true, timeout), plan.timeoutMs);
      const opened = opening.modalVisible && (!opening.nativeDialog || opening.nativeModal);
      await record({ phase: "open-modal", key: "Enter", status: opened ? "passed" : "failed", expected: plan.modal,
        focused: opening.actual, insideModal: opening.insideModal,
        ...(!opened && { detail: opening.modalMatches > 1 ?
          `The modal selector matched ${opening.modalMatches} elements.` : "Enter did not open a unique visible modal." }),
      });
      if (!opened) return "done";

      activePhase = "initial-focus";
      const initial = await probe.evaluate((probe, { selector, timeout, stableMs }) =>
        probe.waitForInitial(selector, timeout, stableMs),
      { selector: plan.initialFocus, timeout: plan.timeoutMs, stableMs: plan.initialFocusStableMs });
      const inventory = await probe.evaluate((probe, selectors) => probe.scan(selectors), plan.tabOrder);
      inventories.push({ run, candidates: inventory.candidates });
      const correctInitial = initial.stable;
      await record({ phase: "initial-focus", status: correctInitial ? "passed" : initial.frameFocused ? "unmeasured" : "failed",
        expected: plan.initialFocus, focused: initial.moved ?? initial.actual,
        insideModal: initial.moved ? initial.movedInsideModal : initial.insideModal,
        ...(initial.frameFocused && { detail: "The initial focus is inside an uninspected frame." }),
        ...(!correctInitial && !initial.frameFocused && { detail: initial.landed ?
          "Focus left the initial target during the stabilization window." :
          "Focus did not land on the expected element inside the modal." }),
      });
      if (!correctInitial) return "done";

      const identities = new Set<number>();
      for (const target of inventory.targets) {
        const { selector, matches, identity } = target;
        const problem = matches !== 1 || identity === null ? `The selector matched ${matches} elements.` :
          !target.insideModal ? "The expected tab stop is outside the modal." :
          identities.has(identity) ? "Two tab-order selectors refer to the same element." : undefined;
        if (problem !== undefined) {
          await record({ phase: "tab-targets", status: "failed", expected: selector, focused: initial.actual,
            insideModal: initial.insideModal, detail: problem });
          return "done";
        }
        if (identity !== null) identities.add(identity);
      }
      await record({ phase: "tab-targets", status: "passed", expected: plan.tabOrder.join(", "),
        focused: initial.actual, insideModal: initial.insideModal });

      const order = inventory.targets;
      const start = order.findIndex(({ identity }) => identity === initial.actual?.identity);
      const staticStart = start < 0;
      if (run === 1 && staticStart) {
        planned["tab-forward"]++;
        planned["tab-backward"]++;
        planned["reach-opener"]++;
        planned["open-modal"]++;
        planned["initial-focus"]++;
        planned["tab-targets"]++;
      }

      async function cycle(key: "Tab" | "Shift+Tab") {
        const forward = key === "Tab";
        const phase = forward ? "tab-forward" : "tab-backward";
        activePhase = phase;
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
            return probe.evaluate((probe, { expected, timeout }) => probe.waitForTab(expected, timeout),
              { expected, timeout: plan.tabTimeoutMs });
          };
          let destination = await press();

          if (!boundaryVisited && (destination.nativeModalEdge || destination.inertIsolated) &&
              destination.browserBoundary && !destination.escaped && !destination.frameFocused) {
            boundaryVisited = true;
            await record({ phase, key, status: "observed", expected: target.selector, focused: destination.actual,
              insideModal: false, browserBoundary: true,
              detail: `Focus entered browser UI at the boundary of ${destination.nativeModalEdge ? "a native modal dialog" :
                "a modal that makes the rest of the page inert"}. Repeating the key checks re-entry.`,
            });
            destination = await press();
          }

          if (destination.focusGuard) {
            await record({ phase, key, status: "observed", expected: target.selector, focused: destination.focusGuard,
              insideModal: false, focusGuard: true,
              detail: "Focus passed through an empty focus guard outside the modal, which returned it to the expected stop.",
            });
          }

          const status = destination.escaped ? "failed" : destination.frameFocused ? "unmeasured" :
            destination.matchesExpected && destination.insideModal && destination.modalVisible ? "passed" : "failed";
          const detail = destination.escaped ? "Focus left the modal during the key transition." :
            destination.frameFocused ? "Focus entered an uninspected frame." :
            destination.targetReplaced ? "The expected tab stop was replaced during the cycle." :
            destination.browserBoundary && !destination.nativeModalEdge && !destination.inertIsolated ?
              "Focus reached the browser UI from a modal whose surroundings are not inert." :
            !destination.insideModal ? "Focus left the modal." :
            !destination.modalVisible ? "The modal closed during Tab navigation." :
            "Focus landed on a different element inside the modal.";
          await record({ phase, key, status, expected: target.selector,
            focused: destination.escaped ?? destination.actual, insideModal: !destination.escaped && destination.insideModal,
            ...(destination.browserBoundary && { browserBoundary: true }),
            ...(status !== "passed" && { detail }),
          });
          if (status !== "passed") return false;
          if (staticStart && count === 0) boundaryVisited = false;
        }
        return true;
      }

      if (run === 1 && !await cycle("Tab")) return "done";
      if (run === 1 && staticStart) return "reopen";
      if (!await cycle("Shift+Tab")) return "done";

      activePhase = "close-modal";
      await probe.evaluate((probe) => probe.startRecording());
      await page.keyboard.press("Escape");
      const closing = await probe.evaluate((probe, timeout) => probe.waitForModal(false, timeout), plan.timeoutMs);
      const closed = closing.modalMatches < 2 && !closing.modalVisible && !closing.nativeDialogOpen;
      await record({ phase: "close-modal", key: "Escape", status: closed ? "passed" : "failed", expected: plan.modal,
        focused: closing.actual, insideModal: closing.insideModal,
        ...(!closed && { detail: "Escape did not close the modal." }),
      });
      if (!closed) return "done";

      activePhase = "return-focus";
      const returnTarget = { selector: plan.returnFocus, ...(plan.returnToOpener && { identity: openerIdentity }) };
      const returned = await probe.evaluate((probe, options) =>
        probe.waitForReturn(options.target, options.timeout, options.stableMs),
      { target: returnTarget, timeout: plan.timeoutMs, stableMs: plan.returnFocusStableMs });
      const stable = returned.stable && !returned.frameFocused;
      const detail = returned.frameFocused ? "The return focus is inside an uninspected frame." :
        returned.targetReplaced ? "The return selector matched a replacement for the original opener." :
        returned.moved ? "Focus left the return target during the stabilization window." :
        "Focus did not stabilize on the expected target outside the closed modal.";
      await record({ phase: "return-focus", status: stable ? "passed" : returned.frameFocused ? "unmeasured" : "failed",
        expected: plan.returnFocus, focused: returned.moved ?? returned.actual, insideModal: returned.insideModal,
        ...(!stable && { detail }),
      });
      return "done";
    } catch (cause) {
      const replaced = await page.evaluate((marker) => !(marker in globalThis), marker)
        .catch(() => navigations.length > 0);
      if (replaced) crossDocument = navigations.at(-1) ?? activePhase;
      throw cause;
    } finally {
      // A navigation destroys the probe's context. Cleanup must not hide the original error.
      await probe.evaluate((probe) => probe.dispose()).catch(() => undefined);
      await probe.dispose().catch(() => undefined);
    }
  }

  let error: string | undefined;
  try {
    if (await runCycle(page, 1) === "reopen") {
      const reopened = await page.context().newPage();
      try {
        await reopened.goto(url, { waitUntil: "load", timeout: 30_000 });
        await runCycle(reopened, 2);
      } finally {
        await reopened.close();
      }
    }
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    error = crossDocument === undefined ? message :
      `The page navigated to another document during the ${crossDocument} phase. ` +
      `Cross-document navigation is unsupported. ${message}`;
  }

  const phaseCoverage = phases.map((phase) => {
    const measured = steps.filter((step) => step.phase === phase);
    const count = (status: Status) => measured.filter((step) => step.status === status).length;
    const passed = count("passed");
    const failed = count("failed");
    const unmeasured = count("unmeasured");
    const unexecuted = Math.max(0, planned[phase] - passed - failed - unmeasured);
    return { phase, planned: planned[phase], passed, failed, unmeasured, unexecuted, observations: count("observed") };
  });
  const passed = error === undefined &&
    phaseCoverage.every((phase) => !phase.failed && !phase.unmeasured && !phase.unexecuted);
  const uninspectedFrames = inventories.flatMap(({ run, candidates }) =>
    candidates.filter(({ kind }) => kind === "frame").map((frame) => ({ run, ...frame })));
  return {
    passed, error: error ?? null, steps,
    coverage: {
      status: steps.some(({ status }) => status === "failed") ? "failed" :
        passed && !uninspectedFrames.length ? "measured" : "partial",
      phases: phaseCoverage,
      dismissal: {
        plannedKeys: ["Escape"],
        attemptedKeys: steps.filter(({ phase }) => phase === "close-modal").map(({ key }) => key),
      },
      browserBoundaryObservations: steps.filter(({ browserBoundary }) => browserBoundary).length,
      focusGuardObservations: steps.filter(({ focusGuard }) => focusGuard).length,
      uninspectedFrames,
      inventories: inventories.map(({ run, candidates }) => ({
        run,
        candidates: candidates.map((candidate) => ({
          ...candidate,
          observed: steps.some((step) => step.run === run && step.insideModal &&
            step.focused?.identity === candidate.identity),
        })),
      })),
    },
  };
}
