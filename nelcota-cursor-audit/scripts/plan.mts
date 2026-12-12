type Pair = [number, number];

export type Viewport = {
  width: number;
  height: number;
};

export type Drag = {
  by: Pair;
  expectDuring?: string | undefined;
  expectAfter?: string | undefined;
};

export type Check = {
  selector: string;
  label?: string | undefined;
  expect?: string | undefined;
  at?: Pair | undefined;
  drag?: Drag | undefined;
  // Set on generated DOM-path selectors, which change with the page structure.
  unstableSelector?: true | undefined;
};

export type CursorPlan = {
  viewport: Viewport;
  checks: Check[];
  menus?: MenuPlan[];
  timeout?: number | undefined;
};

export type MenuPlan = {
  selector: string;
  ready?: string | undefined;
  itemSelector?: string | undefined;
  open: { selector: string; action: "click" | "hover" }[];
  checks: Check[];
};

const discoveryKinds = ["link", "button", "text", "disabled", "drag", "surface", "other"] as const;
type DiscoveryKind = (typeof discoveryKinds)[number];

export type DiscoveryOptions = {
  maxControls: number;
  ready?: string | undefined;
  expect: Partial<Record<DiscoveryKind, string>>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// A misspelled key would otherwise drop an expectation and let the check pass.
function rejectUnknownKeys(
  value: Record<string, unknown>,
  keys: readonly string[],
  where: string,
): void {
  for (const key of Object.keys(value)) {
    if (!keys.includes(key)) throw new Error(`Unknown key "${key}" in ${where}`);
  }
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isOptionalText(value: unknown): value is string | undefined {
  return value === undefined || isText(value);
}

function isPair(value: unknown): value is Pair {
  return Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);
}

function isSampleOffset(value: unknown): value is Pair | undefined {
  return (
    value === undefined || (isPair(value) && value.every((offset) => offset >= 0 && offset < 1))
  );
}

function isDimension(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function parseDrag(value: unknown, checkNumber: number, where: string): Drag {
  const message = `Invalid drag in check ${checkNumber}`;

  if (!isRecord(value)) {
    throw new Error(message);
  }

  rejectUnknownKeys(value, ["by", "expectDuring", "expectAfter"], `${where}.drag`);

  const { by, expectDuring, expectAfter } = value;

  if (!isPair(by) || !by.some(Boolean)) {
    throw new Error(message);
  }

  if (!isOptionalText(expectDuring) || !isOptionalText(expectAfter)) {
    throw new Error(message);
  }

  return { by, expectDuring, expectAfter };
}

function parseCheck(value: unknown, index: number, parent = ""): Check {
  const checkNumber = index + 1;
  const where = `${parent}checks[${index}]`;
  const message = `Invalid selector, label, expect or at in check ${checkNumber}`;

  if (!isRecord(value)) {
    throw new Error(message);
  }

  rejectUnknownKeys(
    value,
    ["selector", "label", "expect", "at", "drag", "unstableSelector"],
    where,
  );

  const { selector, label, expect, at, drag, unstableSelector } = value;

  if (!isText(selector) || !isOptionalText(label) || !isOptionalText(expect)) {
    throw new Error(message);
  }

  if (!isSampleOffset(at) || (unstableSelector !== undefined && unstableSelector !== true)) {
    throw new Error(message);
  }

  const check = {
    selector,
    label,
    expect,
    at,
    ...(unstableSelector === true && { unstableSelector: true as const }),
  };

  if (drag === undefined) {
    return check;
  }

  return { ...check, drag: parseDrag(drag, checkNumber, where) };
}

function parseMenu(value: unknown, index: number): MenuPlan {
  const message = `Invalid selector, ready, itemSelector, open or checks in menu ${index + 1}`;
  if (!isRecord(value)) throw new Error(message);

  const where = `menus[${index}]`;
  rejectUnknownKeys(value, ["selector", "ready", "itemSelector", "open", "checks"], where);

  const { selector, ready, itemSelector, open, checks = [] } = value;

  if (!isText(selector) || !isOptionalText(ready) || !isOptionalText(itemSelector)) {
    throw new Error(message);
  }
  if (!Array.isArray(open) || !open.length || !Array.isArray(checks)) {
    throw new Error(message);
  }

  return {
    selector,
    ready,
    itemSelector,
    open: open.map((step: unknown, stepIndex) => {
      if (!isRecord(step)) throw new Error(message);
      rejectUnknownKeys(step, ["selector", "action"], `${where}.open[${stepIndex}]`);
      if (!isText(step.selector) || (step.action !== "click" && step.action !== "hover")) {
        throw new Error(message);
      }
      return { selector: step.selector, action: step.action };
    }),
    checks: checks.map((check: unknown, checkIndex) => parseCheck(check, checkIndex, `${where}.`)),
  };
}

export function parseDiscovery(value: unknown): DiscoveryOptions {
  if (!isRecord(value)) throw new Error("Plan must be an object");

  const { discovery = {} } = value;
  if (!isRecord(discovery)) throw new Error("discovery must be an object");

  rejectUnknownKeys(discovery, ["maxControls", "ready", "expect"], "discovery");

  const { maxControls = 30, ready, expect = {} } = discovery;

  if (!isDimension(maxControls) || maxControls > 200 || !isRecord(expect)) {
    throw new Error("discovery needs maxControls from 1 to 200 and an expect object");
  }
  if (!isOptionalText(ready)) throw new Error("discovery.ready needs a CSS selector");

  for (const [key, cursor] of Object.entries(expect)) {
    if (!discoveryKinds.some((kind) => kind === key) || !isText(cursor)) {
      throw new Error(`Invalid cursor expectation for discovery category "${key}"`);
    }
  }

  return { maxControls, ...(ready !== undefined && { ready }), expect };
}

export function parsePlan(value: unknown, allowEmpty = false): CursorPlan {
  if (!isRecord(value)) {
    throw new Error("Plan must be an object");
  }

  rejectUnknownKeys(value, ["viewport", "timeout", "checks", "menus", "discovery"], "the plan");
  const { checks = [], menus = [], viewport = { width: 1440, height: 900 }, timeout } = value;

  if (isRecord(viewport)) rejectUnknownKeys(viewport, ["width", "height"], "viewport");
  if (!isRecord(viewport) || !isDimension(viewport.width) || !isDimension(viewport.height)) {
    throw new Error("viewport needs positive integer width and height");
  }

  if (timeout !== undefined && (!isDimension(timeout) || timeout < 100 || timeout > 60_000)) {
    throw new Error("timeout needs an integer from 100 to 60000 milliseconds");
  }

  if (
    !Array.isArray(checks) ||
    !Array.isArray(menus) ||
    (!allowEmpty && !checks.length && !menus.length)
  ) {
    throw new Error("Plan needs at least one check or menu");
  }

  return {
    viewport: { width: viewport.width, height: viewport.height },
    checks: checks.map((check: unknown, index) => parseCheck(check, index)),
    ...(menus.length && { menus: menus.map(parseMenu) }),
    ...(timeout !== undefined && { timeout }),
  };
}
