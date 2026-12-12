import type { GridlinesOptions } from "./probe.mts";

export type ViewportPlan = GridlinesOptions & {
  name: string;
  width: number;
  height: number;
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Also embedded in the browser probe. Unknown keys can silently drop an entire check.
export function rejectUnknownKeys(value: object, keys: readonly string[], where: string): void {
  const unknown = Object.keys(value).find((key) => !keys.includes(key));
  if (unknown !== undefined) throw new TypeError(`Unknown key "${unknown}" in ${where}`);
}

export function dimension(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 200 && value <= 4000;
}

export function parsePlan(value: unknown): ViewportPlan[] {
  if (!record(value) || !record(value.viewports) || !Object.keys(value.viewports).length) {
    throw new Error("Gridlines plan needs a non-empty viewports object");
  }

  const options = ["containers", "spacing", "alignment", "padding", "repeat", "optical", "auto"];
  rejectUnknownKeys(value, ["viewports", ...options], "the Gridlines plan");

  return Object.entries(value.viewports).map(([name, viewport]) => {
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(name) || !record(viewport)) {
      throw new Error(`Invalid viewport name or settings: ${name}`);
    }

    rejectUnknownKeys(viewport, ["width", "height", ...options], `viewports.${name}`);
    const {
      width,
      height = 900,

      containers = value.containers,
      spacing = value.spacing,
      alignment = value.alignment,
      auto = value.auto,
      optical = value.optical,
      padding = value.padding,
      repeat = value.repeat,
    } = viewport;

    if (!dimension(width) || !dimension(height)) {
      throw new Error(`Viewport "${name}" needs width and height from 200 to 4000`);
    }

    if (containers !== undefined && (typeof containers !== "string" || !containers.trim())) {
      throw new Error(`Viewport "${name}" needs a non-empty containers selector`);
    }

    if (spacing !== undefined && !Array.isArray(spacing)) {
      throw new Error(`Viewport "${name}" spacing must be an array`);
    }

    if (alignment !== undefined && !Array.isArray(alignment)) {
      throw new Error(`Viewport "${name}" alignment must be an array`);
    }

    if (
      auto !== undefined &&
      typeof auto !== "boolean" &&
      (typeof auto !== "string" || !auto.trim())
    ) {
      throw new Error(`Viewport "${name}" auto must be a boolean or selector`);
    }
    if (optical !== undefined && typeof optical !== "boolean")
      throw new Error("optical must be a boolean");

    return { name, width, height, containers, spacing, alignment, auto, optical, padding, repeat };
  });
}
