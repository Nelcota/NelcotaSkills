import { readFileSync } from "node:fs";
import { compareManifests } from "./comparison.mts";
import type { ComparableMeasurement, ViewportReport } from "./comparison.mts";

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMeasurement(value: unknown): value is ComparableMeasurement {
  return record(value) && typeof value.key === "string" && typeof value.location === "string" &&
    typeof value.measuredPx === "number" && Number.isFinite(value.measuredPx) &&
    typeof value.expectedPx === "number" && Number.isFinite(value.expectedPx) &&
    typeof value.miss === "boolean" && (value.ambiguous === undefined || value.ambiguous === true) &&
    (value.physicalAxis === undefined || value.physicalAxis === "x" || value.physicalAxis === "y") &&
    (value.referenceKeys === undefined ||
      (Array.isArray(value.referenceKeys) && value.referenceKeys.every((key) => typeof key === "string")));
}

function isViewport(value: unknown, version: number): value is ViewportReport {
  if (!record(value)) return false;

  const { name, width, height, report, screenshot, measured, diagnostics, deviations, measurements } = value;
  return typeof name === "string" &&
    typeof width === "number" && Number.isSafeInteger(width) && width > 0 &&
    typeof height === "number" && Number.isSafeInteger(height) && height > 0 &&
    typeof report === "string" && typeof screenshot === "string" &&
    typeof measured === "number" && Number.isSafeInteger(measured) && measured >= 0 &&
    Array.isArray(diagnostics) && diagnostics.every((item) => typeof item === "string") &&
    (version === 1 ? measurements === undefined : Array.isArray(measurements) && measurements.every(isMeasurement)) &&
    Array.isArray(deviations) && deviations.every((item: unknown) =>
      record(item) && typeof item.key === "string" && typeof item.location === "string" &&
      typeof item.changePx === "number" && Number.isFinite(item.changePx) &&
      (item.evidence === undefined || typeof item.evidence === "string"));
}

function readManifest(path: string): ViewportReport[] {
  const value: unknown = JSON.parse(readFileSync(path, "utf8"));

  if (!record(value) || (value.version !== 1 && value.version !== 2)) {
    throw new Error(`Invalid Gridlines manifest: ${path}`);
  }
  const { version, viewports } = value;
  if (!Array.isArray(viewports) || !viewports.length ||
      !viewports.every((viewport): viewport is ViewportReport => isViewport(viewport, version))) {
    throw new Error(`Invalid Gridlines manifest: ${path}`);
  }

  return viewports;
}

if (import.meta.main) {
  try {
    const [, , before, after, ...extra] = process.argv;
    if (!before || !after || extra.length) {
      throw new Error("usage: node compare.mts <before/gridlines.json> <after/gridlines.json>");
    }

    console.log(JSON.stringify(compareManifests(readManifest(before), readManifest(after)), null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  }
}
