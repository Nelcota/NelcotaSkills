import { createHash } from "node:crypto";
import { resolve } from "node:path";
import type { BrowserContextOptions } from "playwright";

export type Size = [number, number];
export type Viewport = [name: string, size: Size];

export type CaptureCondition =
  | { selector: string; state: "hidden" }
  | {
      selector: string;
      state?: "visible";
      text?: string;
      attribute?: { name: string; value: string };
    };

export type Screen = {
  label: string;
  path: string;

  click?: string | undefined;
  waitFor?: string | CaptureCondition | undefined;
  fullPage?: boolean | undefined;

  expectStatus?: number | undefined;
  expectPath?: string | undefined;
};

export type SheetPlan = {
  viewports?: Record<string, Size>;
  screens?: Screen[];

  discover?: boolean;
  maxDiscoveredScreens?: number;
  basePath?: string;
  ignoreQueryParams?: string[];

  storageState?: string;
  locale?: string;
  colorScheme?: "light" | "dark";
  rowsPerSheet?: number;
  navigationTimeout?: number;
};

export type Plan = {
  viewports: Viewport[];
  screens: Screen[];
  context: BrowserContextOptions;
  rowsPerSheet: number;

  discover: boolean;
  maxDiscoveredScreens: number;
  basePath?: string;
  ignoreQueryParams: string[];
  navigationTimeout: number;
};

const DEFAULT_VIEWPORTS: Record<string, Size> = {
  mobile: [390, 844],
  tablet: [768, 1024],
  desktop: [1440, 900],
};

const maxSlugLength = 80;

// Keeps letters, marks and digits from every script and drops accents from Latin letters.
// Labels without any, such as emoji, use their code points. Long slugs end in a hash of the label.
export function screenSlug(text: string): string {
  // Lowercase after NFKD, which can turn a letter such as ℌ into an uppercase H.
  const characters = [
    ...text
      .normalize("NFKD")
      .toLowerCase()
      .replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, "")
      .normalize("NFC"),
  ];

  const slug =
    characters.length || !text.trim()
      ? characters
      : [...[...text.trim()].map((character) => character.codePointAt(0)?.toString(16)).join("-")];
  if (slug.length <= maxSlugLength) return slug.join("");

  const hash = createHash("sha256").update(text).digest("hex").slice(0, 8);
  return `${slug.slice(0, maxSlugLength).join("").replace(/-$/, "")}-${hash}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// A misspelled key, such as "expectstatus", would otherwise drop the setting without a warning.
function rejectUnknownKeys(
  value: Record<string, unknown>,
  known: readonly string[],
  where: string,
) {
  const unknown = Object.keys(value).find((key) => !known.includes(key));
  if (unknown !== undefined) throw new Error(`Unknown key "${unknown}" in ${where}`);
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isOptionalText(value: unknown): value is string | undefined {
  return value === undefined || isText(value);
}

function isIntegerIn(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

function isSize(value: unknown): value is Size {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((side) => isIntegerIn(side, 200, 4000))
  );
}

function parseViewports(value: unknown): Viewport[] {
  if (!isRecord(value)) {
    throw new Error("viewports must map names to [width, height]");
  }

  const entries = Object.entries(value);
  const viewports = entries.filter((entry): entry is Viewport => isSize(entry[1]));

  if (!viewports.length || viewports.length !== entries.length) {
    throw new Error("Each viewport needs [width, height] between 200 and 4000 CSS pixels");
  }

  return viewports;
}

function parseCondition(value: unknown, index: number): Screen["waitFor"] {
  if (value === undefined || isText(value)) return value;

  const error = new Error(`Invalid waitFor condition in screen ${index + 1}`);
  if (!isRecord(value)) throw error;
  rejectUnknownKeys(value, ["selector", "state", "text", "attribute"], `screens[${index}].waitFor`);
  if (!isText(value.selector)) throw error;

  const { selector, state = "visible", text, attribute } = value;
  if (state === "hidden" && text === undefined && attribute === undefined)
    return { selector, state };
  if (state !== "visible" || !isOptionalText(text)) throw error;

  const condition = { selector, state, ...(text !== undefined && { text }) } as const;
  if (attribute === undefined) return condition;

  if (!isRecord(attribute)) throw error;
  rejectUnknownKeys(attribute, ["name", "value"], `screens[${index}].waitFor.attribute`);
  if (!isText(attribute.name) || typeof attribute.value !== "string") throw error;

  return { ...condition, attribute: { name: attribute.name, value: attribute.value } };
}

const screenKeys = [
  "label",
  "path",

  "click",
  "waitFor",
  "fullPage",

  "expectStatus",
  "expectPath",
] as const satisfies readonly (keyof Screen)[];

const planKeys = [
  "viewports",
  "screens",

  "discover",
  "maxDiscoveredScreens",
  "basePath",
  "ignoreQueryParams",

  "storageState",
  "locale",
  "colorScheme",
  "rowsPerSheet",
  "navigationTimeout",
] as const satisfies readonly (keyof SheetPlan)[];

function parseScreen(screen: unknown, index: number): Screen {
  const message = `Invalid label, path, click, waitFor, fullPage, expectStatus or expectPath in screen ${index + 1}`;

  if (!isRecord(screen)) {
    throw new Error(message);
  }

  rejectUnknownKeys(screen, screenKeys, `screens[${index}]`);
  const { label, path, click, waitFor, fullPage, expectStatus, expectPath } = screen;

  if (!isText(label) || typeof path !== "string") {
    throw new Error(message);
  }

  if (!isOptionalText(click) || !isOptionalText(expectPath)) {
    throw new Error(message);
  }

  if (fullPage !== undefined && typeof fullPage !== "boolean") {
    throw new Error(message);
  }

  if (expectStatus !== undefined && !isIntegerIn(expectStatus, 100, 599)) {
    throw new Error(message);
  }

  return {
    label,
    path,

    click,
    waitFor: parseCondition(waitFor, index),
    fullPage,

    expectStatus,
    expectPath,
  };
}

// Labels name rows exactly. Labels that share a slug get numbered screenshot files.
function parseScreens(values: unknown[]): Screen[] {
  const screens = values.map(parseScreen);
  const usedLabels = new Set<string>();

  for (const { label } of screens) {
    if (usedLabels.has(label)) {
      throw new Error(`Two screens share the label "${label}"`);
    }

    usedLabels.add(label);
  }

  return screens;
}

export function parsePlan(value: unknown): Plan {
  if (!isRecord(value)) {
    throw new Error("Plan must be an object");
  }

  rejectUnknownKeys(value, planKeys, "the plan");

  const {
    screens = [],
    viewports = DEFAULT_VIEWPORTS,

    storageState,
    locale,
    colorScheme,
    rowsPerSheet = 5,

    discover,
    maxDiscoveredScreens = 100,
    basePath,
    ignoreQueryParams = ["utm_*"],
    navigationTimeout = 30_000,
  } = value;

  const sizes = parseViewports(viewports);

  if (!Array.isArray(screens)) {
    throw new Error("screens must be an array");
  }

  if (discover !== undefined && typeof discover !== "boolean") {
    throw new Error("discover must be a boolean");
  }

  if (!isIntegerIn(maxDiscoveredScreens, 1, 1_000)) {
    throw new Error("maxDiscoveredScreens must be from 1 to 1000");
  }

  if (
    basePath !== undefined &&
    (!isText(basePath) ||
      !/^\/(?!\/)[^?#\\\s]*$/.test(basePath) ||
      /(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)/i.test(basePath))
  ) {
    throw new Error("basePath must be an absolute URL path such as /app");
  }

  if (
    !Array.isArray(ignoreQueryParams) ||
    !ignoreQueryParams.every((name): name is string => isText(name) && /^[^*\s]+\*?$/.test(name))
  ) {
    throw new Error(
      "ignoreQueryParams must be an array of parameter names or prefixes ending in *",
    );
  }

  const discoveryEnabled = discover ?? screens.length === 0;

  if (!screens.length && !discoveryEnabled) {
    throw new Error("Plan needs at least one screen or discovery");
  }

  if (
    !isOptionalText(storageState) ||
    !isOptionalText(locale) ||
    (colorScheme !== undefined && colorScheme !== "light" && colorScheme !== "dark")
  ) {
    throw new Error("Invalid storageState, locale or colorScheme");
  }

  if (!isIntegerIn(rowsPerSheet, 1, 20)) {
    throw new Error("rowsPerSheet must be an integer from 1 to 20");
  }

  if (!isIntegerIn(navigationTimeout, 1_000, 300_000)) {
    throw new Error("navigationTimeout must be an integer from 1000 to 300000 milliseconds");
  }

  return {
    viewports: sizes,
    screens: parseScreens(screens),
    rowsPerSheet,

    discover: discoveryEnabled,
    maxDiscoveredScreens,
    ...(basePath !== undefined && {
      basePath: new URL(basePath, "https://screen-sheet.invalid").pathname.replace(/\/+$/, ""),
    }),
    ignoreQueryParams,
    navigationTimeout,

    context: {
      reducedMotion: "reduce",
      ...(storageState === undefined ? {} : { storageState: resolve(storageState) }),
      ...(locale === undefined ? {} : { locale }),
      ...(colorScheme === undefined ? {} : { colorScheme }),
    },
  };
}
