import { resolve } from "node:path";
import type { BrowserContextOptions } from "playwright";

export type Size = [number, number];
export type Viewport = [name: string, size: Size];

export type Screen = {
  label: string;
  path: string;
  click?: string | undefined;
  waitFor?: string | undefined;
  fullPage?: boolean | undefined;
  expectStatus?: number | undefined;
  expectPath?: string | undefined;
};

export type SheetPlan = {
  viewports?: Record<string, Size>;
  screens?: Screen[];
  discover?: boolean;
  maxDiscoveredScreens?: number;
  storageState?: string;
  locale?: string;
  colorScheme?: "light" | "dark";
  rowsPerSheet?: number;
};

export type Plan = {
  viewports: Viewport[];
  screens: Screen[];
  context: BrowserContextOptions;
  rowsPerSheet: number;
  discover: boolean;
  maxDiscoveredScreens: number;
};

const DEFAULT_VIEWPORTS: Record<string, Size> = {
  mobile: [390, 844],
  tablet: [768, 1024],
  desktop: [1440, 900],
};

export function screenSlug(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w]+/g, "-")
    .replace(/^-|-$/g, "");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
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

function parseScreen(screen: unknown, index: number): Screen {
  const message = `Invalid label, path, click, waitFor, fullPage, expectStatus or expectPath in screen ${index + 1}`;

  if (!isRecord(screen)) {
    throw new Error(message);
  }

  const { label, path, click, waitFor, fullPage, expectStatus, expectPath } = screen;

  if (!isText(label) || typeof path !== "string") {
    throw new Error(message);
  }

  if (!isOptionalText(click) || !isOptionalText(waitFor) || !isOptionalText(expectPath)) {
    throw new Error(message);
  }

  if (fullPage !== undefined && typeof fullPage !== "boolean") {
    throw new Error(message);
  }

  if (expectStatus !== undefined && !isIntegerIn(expectStatus, 100, 599)) {
    throw new Error(message);
  }

  return { label, path, click, waitFor, fullPage, expectStatus, expectPath };
}

function parseScreens(values: unknown[]): Screen[] {
  const screens = values.map(parseScreen);
  const usedSlugs = new Set<string>();

  for (const { label } of screens) {
    const slug = screenSlug(label);

    if (usedSlugs.has(slug)) {
      throw new Error(`Two screens share the label "${label}"`);
    }

    usedSlugs.add(slug);
  }

  return screens;
}

export function parsePlan(value: unknown): Plan {
  if (!isRecord(value)) {
    throw new Error("Plan must be an object");
  }

  const {
    screens = [],
    viewports = DEFAULT_VIEWPORTS,
    storageState,
    locale,
    colorScheme,
    rowsPerSheet = 5,
    discover,
    maxDiscoveredScreens = 100,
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

  return {
    viewports: sizes,
    screens: parseScreens(screens),
    rowsPerSheet,
    discover: discoveryEnabled,
    maxDiscoveredScreens,
    context: {
      reducedMotion: "reduce",
      ...(storageState === undefined ? {} : { storageState: resolve(storageState) }),
      ...(locale === undefined ? {} : { locale }),
      ...(colorScheme === undefined ? {} : { colorScheme }),
    },
  };
}
