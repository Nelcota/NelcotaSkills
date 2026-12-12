import { randomUUID } from "node:crypto";
import type { Page, Request } from "playwright";
import { createFocusProbe } from "./focus.mts";
import { exerciseModal } from "./modal-cycle.mts";
import { createModalReport } from "./modal-report.mts";
import type { CaptureOptions, Phase } from "./modal-report.mts";
import type { ModalPlan } from "./plan.mts";

export async function auditModal(page: Page, plan: ModalPlan, options: CaptureOptions) {
  const report = createModalReport(plan, options);
  const url = page.url();
  let crossDocument: Phase | undefined;

  async function runCycle(page: Page, run: 1 | 2) {
    let activePhase: Phase = "reach-opener";
    let navigation: Phase | undefined;
    const onRequest = (request: Request) => {
      if (request.isNavigationRequest() && request.frame() === page.mainFrame())
        navigation = activePhase;
    };
    const marker = `__nelcotaKeyboardAudit_${randomUUID()}`;
    let marked = false;
    let probe: Awaited<ReturnType<typeof createFocusProbe>> | undefined;
    page.on("request", onRequest);
    try {
      await page.evaluate((marker) => {
        Object.defineProperty(globalThis, marker, { value: true, configurable: true });
      }, marker);
      marked = true;
      probe = await createFocusProbe(page, plan.modal);
      return await exerciseModal(page, plan, probe, run, report, (phase) => {
        activePhase = phase;
      });
    } catch (cause) {
      // Hash updates and pushState leave the original document in place.
      const replaced =
        marked &&
        (await page
          .evaluate((marker) => !(marker in globalThis), marker)
          .catch(() => navigation !== undefined));
      if (replaced) crossDocument = navigation ?? activePhase;
      throw cause;
    } finally {
      page.off("request", onRequest);
      if (probe) {
        // A navigation destroys the probe's context. Cleanup must not hide the original error.
        await probe.evaluate((probe) => probe.dispose()).catch(() => undefined);
        await probe.dispose().catch(() => undefined);
      }
      if (marked)
        await page
          .evaluate((key) => Reflect.deleteProperty(globalThis, key), marker)
          .catch(() => undefined);
    }
  }

  let error: string | undefined;
  try {
    if ((await runCycle(page, 1)) === "reopen") {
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
    error =
      crossDocument === undefined
        ? message
        : `The page navigated to another document during the ${crossDocument} phase. ` +
          `Cross-document navigation is unsupported. ${message}`;
  }
  return report.finish(error);
}
