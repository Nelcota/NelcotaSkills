import { readFileSync } from "node:fs";
import { compareManifests } from "./comparison.mts";
import type { ViewportReport } from "./comparison.mts";

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isViewport(value: unknown): value is ViewportReport {
  if (!record(value)) return false;

  const { name, width, height, report, screenshot, measured, diagnostics, deviations } = value;
  return typeof name === "string" &&
    typeof width === "number" && Number.isSafeInteger(width) && width > 0 &&
    typeof height === "number" && Number.isSafeInteger(height) && height > 0 &&
    typeof report === "string" && typeof screenshot === "string" &&
    typeof measured === "number" && Number.isSafeInteger(measured) && measured >= 0 &&
    Array.isArray(diagnostics) && diagnostics.every((item) => typeof item === "string") &&
    Array.isArray(deviations) && deviations.every((item: unknown) =>
      record(item) && typeof item.key === "string" && typeof item.location === "string" &&
      typeof item.changePx === "number" && Number.isFinite(item.changePx));
}

function readManifest(path: string): ViewportReport[] {
  const value: unknown = JSON.parse(readFileSync(path, "utf8"));

  if (!record(value) || value.version !== 1 || !Array.isArray(value.viewports) ||
    !value.viewports.length || !value.viewports.every(isViewport)) {
    throw new Error(`Invalid Gridlines manifest: ${path}`);
  }

  return value.viewports;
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
