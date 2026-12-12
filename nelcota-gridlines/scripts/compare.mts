import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { compareManifests } from "./comparison.mts";
import type { ComparableMeasurement, ViewportReport } from "./comparison.mts";

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMeasurement(value: unknown): value is ComparableMeasurement {
  return (
    record(value) &&
    typeof value.key === "string" &&
    typeof value.location === "string" &&
    typeof value.measuredPx === "number" &&
    Number.isFinite(value.measuredPx) &&
    typeof value.expectedPx === "number" &&
    Number.isFinite(value.expectedPx) &&
    typeof value.miss === "boolean" &&
    (value.ambiguous === undefined || value.ambiguous === true) &&
    (value.physicalAxis === undefined ||
      value.physicalAxis === "x" ||
      value.physicalAxis === "y") &&
    (value.referenceKeys === undefined ||
      (Array.isArray(value.referenceKeys) &&
        value.referenceKeys.every((key) => typeof key === "string")))
  );
}

function isViewport(value: unknown, version: number): value is ViewportReport {
  if (!record(value)) return false;

  const {
    name,
    width,
    height,
    report,
    screenshot,
    measured,
    diagnostics,
    deviations,
    measurements,
  } = value;
  return (
    typeof name === "string" &&
    typeof width === "number" &&
    Number.isSafeInteger(width) &&
    width > 0 &&
    typeof height === "number" &&
    Number.isSafeInteger(height) &&
    height > 0 &&
    typeof report === "string" &&
    typeof screenshot === "string" &&
    typeof measured === "number" &&
    Number.isSafeInteger(measured) &&
    measured >= 0 &&
    Array.isArray(diagnostics) &&
    diagnostics.every((item) => typeof item === "string") &&
    (version === 1
      ? measurements === undefined
      : Array.isArray(measurements) && measurements.every(isMeasurement)) &&
    Array.isArray(deviations) &&
    deviations.every(
      (item: unknown) =>
        record(item) &&
        typeof item.key === "string" &&
        typeof item.location === "string" &&
        typeof item.changePx === "number" &&
        Number.isFinite(item.changePx) &&
        (item.evidence === undefined || typeof item.evidence === "string"),
    )
  );
}

type RunError = { viewport: string; message: string };

function isRunError(value: unknown): value is RunError {
  return record(value) && typeof value.viewport === "string" && typeof value.message === "string";
}

// A failed audit writes its manifest with an error and the viewports measured before the failure.
function readManifest(path: string): { viewports: ViewportReport[]; error?: RunError } {
  const value: unknown = JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));

  if (!record(value) || (value.version !== 1 && value.version !== 2)) {
    throw new Error(`Invalid Gridlines manifest: ${path}`);
  }
  const { version, viewports, error } = value;
  if (
    (error !== undefined && !isRunError(error)) ||
    !Array.isArray(viewports) ||
    (!viewports.length && error === undefined) ||
    !viewports.every((viewport): viewport is ViewportReport => isViewport(viewport, version))
  ) {
    throw new Error(`Invalid Gridlines manifest: ${path}`);
  }

  if (new Set(viewports.map(({ name }) => name)).size !== viewports.length) {
    throw new Error(`Duplicate viewport name in Gridlines manifest: ${path}`);
  }
  for (const { measurements, deviations, measured, name } of viewports) {
    if (!measurements) continue;
    const keys = measurements
      .filter(({ miss }) => miss)
      .map(({ key }) => key)
      .sort();
    const reported = deviations.map(({ key }) => key).sort();
    if (measurements.length !== measured || JSON.stringify(keys) !== JSON.stringify(reported)) {
      throw new Error(`Inconsistent Gridlines measurements for "${name}" in ${path}`);
    }
  }
  return { viewports, ...(error !== undefined && { error }) };
}

if (import.meta.main) {
  try {
    const {
      positionals: [before, after, ...extra],
      values,
    } = parseArgs({
      allowPositionals: true,
      options: { "fail-on-regression": { type: "boolean" } },
    });
    if (!before || !after || extra.length) {
      throw new Error(
        "usage: node compare.mts <before/gridlines.json> <after/gridlines.json> [--fail-on-regression]",
      );
    }

    const baseline = readManifest(before);
    const current = readManifest(after);
    const failed = [
      ...(baseline.error ? [{ run: "before", ...baseline.error }] : []),
      ...(current.error ? [{ run: "after", ...current.error }] : []),
    ];
    const result = compareManifests(baseline.viewports, current.viewports);
    const summary = {
      compared: result.comparisons.length,
      added: 0,
      resolved: 0,
      persistent: 0,
      improved: 0,
      worsened: 0,
      unverified: 0,
      missingChecks: 0,
      complete: true,
    };
    for (const viewport of result.comparisons) {
      summary.added += viewport.added.length;
      summary.resolved += viewport.resolved.length;
      summary.persistent += viewport.persistent.length;
      summary.unverified += viewport.unverified.length;
      summary.missingChecks += viewport.missingChecks.length;
      for (const { trend } of viewport.persistent) {
        if (trend !== "stable") summary[trend]++;
      }
    }
    summary.complete =
      !failed.length &&
      !summary.unverified &&
      !summary.missingChecks &&
      !result.unmeasured.length &&
      !result.incomplete.length &&
      !result.missingInBefore.length &&
      !result.missingInAfter.length &&
      [...baseline.viewports, ...current.viewports].every(
        ({ measurements }) => measurements !== undefined,
      );
    console.log(JSON.stringify({ summary, ...result, failed }, null, 2));
    if (values["fail-on-regression"] && (!summary.complete || summary.added || summary.worsened)) {
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  }
}
