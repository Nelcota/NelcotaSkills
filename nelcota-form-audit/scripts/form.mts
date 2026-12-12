import type { Browser } from "playwright";
import type { FormPlan } from "./plan.mts";
import { createScenarioRunner } from "./scenario-runner.mts";
import type { Check } from "./scenario-runner.mts";
import { formScenarios } from "./scenarios.mts";
import type { Status } from "./scenario-outcomes.mts";

export async function auditForm(browser: Browser, url: URL, plan: FormPlan, outDir: string) {
  const runScenario = createScenarioRunner(browser, url, plan, outDir);
  const checks: Check[] = [];

  for (const scenario of formScenarios(plan)) {
    checks.push(await runScenario(scenario, checks.length));
  }

  return buildFormReport(checks, plan);
}

function buildFormReport(checks: Check[], plan: FormPlan) {
  const count = (status: Status) => checks.filter((check) => check.status === status).length;
  const passed = checks.every(({ passed }) => passed);

  return {
    passed,
    checks,
    coverage: {
      status: count("failed") > 0 ? "failed" : passed ? "measured" : "partial",
      planned: checks.length,
      passed: count("passed"),
      failed: count("failed"),
      unmeasured: count("unmeasured"),
      manualReview: count("manual-review"),
      notExecuted: count("not-executed"),

      retryAfterError: plan.retryAfterError
        ? (checks.find(({ check }) => check === "preserve-on-error")?.evidence.retry?.status ??
          "not-executed")
        : "not-planned",

      timeoutMs: plan.timeoutMs,
      observationWindowMs: plan.observationMs,
    },
  };
}
