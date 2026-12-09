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
};

export type CursorPlan = {
  viewport: Viewport;
  checks: Check[];
};

const discoveryKinds = ["link", "button", "text", "disabled", "drag", "surface", "other"] as const;
type DiscoveryKind = (typeof discoveryKinds)[number];

export type DiscoveryOptions = {
  maxControls: number;
  expect: Partial<Record<DiscoveryKind, string>>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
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

function parseDrag(value: unknown, checkNumber: number): Drag {
  const message = `Invalid drag in check ${checkNumber}`;

  if (!isRecord(value)) {
    throw new Error(message);
  }

  const { by, expectDuring, expectAfter } = value;

  if (!isPair(by) || !by.some(Boolean)) {
    throw new Error(message);
  }

  if (!isOptionalText(expectDuring) || !isOptionalText(expectAfter)) {
    throw new Error(message);
  }

  return { by, expectDuring, expectAfter };
}

function parseCheck(value: unknown, index: number): Check {
  const checkNumber = index + 1;
  const message = `Invalid selector, label, expect or at in check ${checkNumber}`;

  if (!isRecord(value)) {
    throw new Error(message);
  }

  const { selector, label, expect, at, drag } = value;

  if (!isText(selector) || !isOptionalText(label) || !isOptionalText(expect)) {
    throw new Error(message);
  }

  if (!isSampleOffset(at)) {
    throw new Error(message);
  }

  const check = { selector, label, expect, at };

  if (drag === undefined) {
    return check;
  }

  return { ...check, drag: parseDrag(drag, checkNumber) };
}

export function parseDiscovery(value: unknown): DiscoveryOptions {
  if (!isRecord(value)) throw new Error("Plan must be an object");

  const { discovery = {} } = value;
  if (!isRecord(discovery)) throw new Error("discovery must be an object");

  const { maxControls = 30, expect = {} } = discovery;
  if (!isDimension(maxControls) || maxControls > 200 || !isRecord(expect)) {
    throw new Error("discovery needs maxControls from 1 to 200 and an expect object");
  }

  for (const [key, cursor] of Object.entries(expect)) {
    if (!discoveryKinds.some((kind) => kind === key) || !isText(cursor)) {
      throw new Error(`Invalid cursor expectation for discovery category "${key}"`);
    }
  }

  return { maxControls, expect };
}

export function parsePlan(value: unknown, allowEmpty = false): CursorPlan {
  if (!isRecord(value)) {
    throw new Error("Plan must be an object");
  }

  const { checks = [], viewport = { width: 1440, height: 900 } } = value;

  if (!isRecord(viewport) || !isDimension(viewport.width) || !isDimension(viewport.height)) {
    throw new Error("viewport needs positive integer width and height");
  }

  if (!Array.isArray(checks) || (!allowEmpty && !checks.length)) {
    throw new Error("Plan needs at least one check");
  }

  return {
    viewport: { width: viewport.width, height: viewport.height },
    checks: checks.map(parseCheck),
  };
}
