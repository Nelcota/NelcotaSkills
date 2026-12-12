import { join } from "node:path";
import type { Page } from "playwright";
import type { FocusCandidate, FocusEvidence } from "./focus.mts";
import type { ModalPlan } from "./plan.mts";

const phases = [
  "reach-opener",
  "open-modal",
  "initial-focus",
  "tab-targets",
  "tab-forward",
  "tab-backward",
  "close-modal",
  "return-focus",
] as const;
export type Phase = (typeof phases)[number];
export type Status = "passed" | "failed" | "observed" | "unmeasured";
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

export type CaptureOptions = { outDir: string; captureFocus: boolean };

export function createModalReport(plan: ModalPlan, { outDir, captureFocus }: CaptureOptions) {
  const steps: Step[] = [];
  const inventories: { run: number; candidates: FocusCandidate[] }[] = [];
  const planned: Record<Phase, number> = {
    "reach-opener": 1,
    "open-modal": 1,
    "initial-focus": 1,
    "tab-targets": 1,
    "tab-forward": plan.tabOrder.length,
    "tab-backward": plan.tabOrder.length,
    "close-modal": 1,
    "return-focus": 1,
  };

  function recorder(page: Page, run: number) {
    return async (step: Omit<Step, "run">) => {
      if (
        step.status === "failed" ||
        step.status === "unmeasured" ||
        (captureFocus && step.status === "passed")
      ) {
        const screenshot = join(outDir, `${steps.length + 1}-${step.phase}-${step.status}.png`);
        await page.screenshot({ path: screenshot });
        step.screenshot = screenshot;
      }
      steps.push({ ...step, run });
    };
  }

  function planReopen() {
    planned["tab-forward"]++;
    planned["tab-backward"]++;
    planned["reach-opener"]++;
    planned["open-modal"]++;
    planned["initial-focus"]++;
    planned["tab-targets"]++;
  }

  function finish(error?: string) {
    const phaseCoverage = phases.map((phase) => {
      const measured = steps.filter((step) => step.phase === phase);
      const count = (status: Status) => measured.filter((step) => step.status === status).length;
      const passed = count("passed");
      const failed = count("failed");
      const unmeasured = count("unmeasured");
      const unexecuted = Math.max(0, planned[phase] - passed - failed - unmeasured);
      return {
        phase,
        planned: planned[phase],
        passed,
        failed,
        unmeasured,
        unexecuted,
        observations: count("observed"),
      };
    });
    const passed =
      error === undefined &&
      phaseCoverage.every((phase) => !phase.failed && !phase.unmeasured && !phase.unexecuted);
    const uninspectedFrames = inventories.flatMap(({ run, candidates }) =>
      candidates.filter(({ kind }) => kind === "frame").map((frame) => ({ run, ...frame })),
    );
    return {
      passed,
      error: error ?? null,
      steps,
      coverage: {
        status: steps.some(({ status }) => status === "failed")
          ? "failed"
          : passed && !uninspectedFrames.length
            ? "measured"
            : "partial",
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
            observed: steps.some(
              (step) =>
                step.run === run &&
                step.insideModal &&
                step.focused?.identity === candidate.identity,
            ),
          })),
        })),
      },
    };
  }

  return { recorder, planReopen, inventories, finish };
}

export type ModalReport = ReturnType<typeof createModalReport>;
