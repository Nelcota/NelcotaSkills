import type { Level } from "./color.mts";

export const stateNames = ["hover", "focus-visible", "active"] as const;
export type StateName = (typeof stateNames)[number];

export type Theme = {
  name: string;
  colorScheme: "light" | "dark";
  htmlClass: string | null;
  htmlAttributes: Record<string, string>;
};

export type StateTarget = { selector: string; states: StateName[] };

export type ColorPlan = {
  scope: string;
  ignore: string[];
  level: Level;

  themes: Theme[];
  viewport: { width: number; height: number };
  maxScreens: number;

  states: StateTarget[];
  autoStates: boolean;
  maxAutoStates: number;

  waitFor: string | null;
  settleMs: number;
  timeoutMs: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSelector(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/** Rejects keys the plan does not define, so a misspelled field is not silently ignored. */
function onlyKeys(value: Record<string, unknown>, keys: string[], where: string) {
  const unknown = Object.keys(value).find((key) => !keys.includes(key));
  if (unknown !== undefined) throw new Error(`Unknown key "${unknown}" in ${where}`);
}

function isIntegerIn(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

/** A theme name as part of a file name: separators and reserved characters such as / and : become dashes. */
export function filePart(name: string) {
  return name.replace(/[^\p{L}\p{N}._-]+/gu, "-").replace(/^[-.]+|-+$/g, "") || "theme";
}

function parseTheme(value: unknown): Theme {
  if (!isRecord(value)) throw new Error("Each theme must be an object");

  onlyKeys(value, ["name", "colorScheme", "htmlClass", "htmlAttributes"], "a theme");

  const { name, colorScheme = "light", htmlClass = null, htmlAttributes = {} } = value;

  if (!isSelector(name)) throw new Error("Each theme needs a non-empty name");
  if (colorScheme !== "light" && colorScheme !== "dark") {
    throw new Error(`Theme ${name}: colorScheme must be "light" or "dark"`);
  }
  if (htmlClass !== null && (typeof htmlClass !== "string" || !/^\S+$/.test(htmlClass))) {
    throw new Error(`Theme ${name}: htmlClass must be one class name without spaces`);
  }
  if (
    !isRecord(htmlAttributes) ||
    !Object.values(htmlAttributes).every((v) => typeof v === "string") ||
    !Object.keys(htmlAttributes).every((key) => /^[A-Za-z_:][\w.:-]*$/.test(key))
  ) {
    throw new Error(`Theme ${name}: htmlAttributes must map attribute names to strings`);
  }

  return { name, colorScheme, htmlClass, htmlAttributes: htmlAttributes as Record<string, string> };
}

function parseStateTarget(value: unknown): StateTarget {
  if (!isRecord(value) || !isSelector(value.selector)) {
    throw new Error("Each states entry needs a non-empty selector");
  }

  onlyKeys(value, ["selector", "states"], "a states entry");

  const { selector, states } = value;
  if (
    !Array.isArray(states) ||
    !states.length ||
    !states.every((state) => (stateNames as readonly unknown[]).includes(state)) ||
    new Set(states).size !== states.length
  ) {
    throw new Error(`${selector}: states must list distinct values from ${stateNames.join(", ")}`);
  }

  return { selector, states: states as StateName[] };
}

export function parseColorPlan(value: unknown): ColorPlan {
  if (!isRecord(value)) throw new Error("The color audit plan must be an object");

  onlyKeys(
    value,
    [
      "scope",
      "ignore",
      "level",

      "themes",
      "viewport",
      "maxScreens",

      "states",
      "autoStates",
      "maxAutoStates",

      "waitFor",
      "settleMs",
      "timeoutMs",
    ],
    "the color audit plan",
  );

  const {
    scope = "body",
    ignore = [],
    level = "AA",

    themes = [{ name: "light" }],
    viewport = { width: 1280, height: 800 },
    maxScreens = 6,

    states = [],
    autoStates = true,
    maxAutoStates = 24,

    waitFor = null,
    settleMs = 300,
    timeoutMs = 5000,
  } = value;

  if (!isSelector(scope)) throw new Error("scope must be a non-empty CSS selector");
  if (!Array.isArray(ignore) || !ignore.every(isSelector))
    throw new Error("ignore must be a list of CSS selectors");
  if (level !== "AA" && level !== "AAA") throw new Error('level must be "AA" or "AAA"');

  if (!Array.isArray(themes) || !themes.length || themes.length > 6)
    throw new Error("themes must list 1 to 6 themes");
  const parsedThemes = themes.map(parseTheme);
  if (new Set(parsedThemes.map(({ name }) => name)).size !== parsedThemes.length) {
    throw new Error("Theme names must be distinct");
  }

  // Screenshot names start with the theme name. Compared without case for case-insensitive file systems.
  const files = new Map<string, string>();
  for (const { name } of parsedThemes) {
    const file = filePart(name).toLowerCase();
    const other = files.get(file);
    if (other !== undefined)
      throw new Error(`Themes ${other} and ${name} map to the same file name`);
    files.set(file, name);
  }

  if (isRecord(viewport)) onlyKeys(viewport, ["width", "height"], "viewport");
  if (
    !isRecord(viewport) ||
    !isIntegerIn(viewport.width, 240, 3840) ||
    !isIntegerIn(viewport.height, 240, 2160)
  ) {
    throw new Error("viewport needs integer width 240-3840 and height 240-2160");
  }

  if (!Array.isArray(states) || states.length > 50)
    throw new Error("states must list at most 50 targets");
  if (typeof autoStates !== "boolean") throw new Error("autoStates must be a boolean");
  if (!isIntegerIn(maxScreens, 1, 40) || !isIntegerIn(maxAutoStates, 0, 100)) {
    throw new Error("maxScreens must be 1 to 40 and maxAutoStates must be 0 to 100");
  }

  if (waitFor !== null && !isSelector(waitFor)) throw new Error("waitFor must be a selector");
  if (!isIntegerIn(settleMs, 0, 10_000) || !isIntegerIn(timeoutMs, 100, 60_000)) {
    throw new Error("settleMs must be 0 to 10000 and timeoutMs must be 100 to 60000");
  }

  return {
    scope,
    ignore,
    level,

    themes: parsedThemes,
    viewport: { width: viewport.width, height: viewport.height },
    maxScreens,

    states: states.map(parseStateTarget),
    autoStates,
    maxAutoStates,

    waitFor,
    settleMs,
    timeoutMs,
  };
}
