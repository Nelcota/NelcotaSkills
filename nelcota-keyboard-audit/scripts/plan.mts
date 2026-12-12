export type ModalPlan = {
  opener: string;
  modal: string;

  initialFocus: string;
  tabOrder: string[];
  returnFocus: string;
  returnToOpener: boolean;

  maxOpenerTabs: number;
  timeoutMs: number;
  tabTimeoutMs: number;
  initialFocusStableMs: number;
  returnFocusStableMs: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSelector(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isIntegerIn(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

const planKeys = new Set([
  "opener",
  "modal",

  "initialFocus",
  "tabOrder",
  "returnFocus",

  "maxOpenerTabs",
  "timeoutMs",
  "tabTimeoutMs",
  "initialFocusStableMs",
  "returnFocusStableMs",
]);

export function parseModalPlan(value: unknown): ModalPlan {
  if (!isRecord(value)) throw new Error("The keyboard audit plan must be an object");

  const unknown = Object.keys(value).find((key) => !planKeys.has(key));
  if (unknown !== undefined) throw new Error(`Unknown key "${unknown}" in the keyboard audit plan`);

  const {
    opener,
    modal,

    initialFocus,
    tabOrder,
    returnFocus = opener,

    maxOpenerTabs = 30,
    timeoutMs = 1500,
    tabTimeoutMs = 150,
    initialFocusStableMs = 350,
    returnFocusStableMs = 350,
  } = value;

  if (
    !isSelector(opener) ||
    !isSelector(modal) ||
    !isSelector(initialFocus) ||
    !isSelector(returnFocus)
  ) {
    throw new Error(
      "Provide non-empty CSS selectors for opener, modal, initialFocus, and optional returnFocus",
    );
  }

  if (
    !Array.isArray(tabOrder) ||
    !tabOrder.length ||
    tabOrder.length > 50 ||
    !tabOrder.every(isSelector) ||
    new Set(tabOrder).size !== tabOrder.length
  ) {
    throw new Error("tabOrder must contain 1 to 50 distinct CSS selectors");
  }

  if (!isIntegerIn(maxOpenerTabs, 1, 100) || !isIntegerIn(timeoutMs, 100, 10_000)) {
    throw new Error("maxOpenerTabs must be 1 to 100 and timeoutMs must be 100 to 10000");
  }
  if (
    !isIntegerIn(tabTimeoutMs, 20, 2000) ||
    !isIntegerIn(initialFocusStableMs, 50, 2000) ||
    !isIntegerIn(returnFocusStableMs, 50, 2000)
  ) {
    throw new Error(
      "tabTimeoutMs must be 20 to 2000, and initialFocusStableMs and returnFocusStableMs " +
        "must be 50 to 2000",
    );
  }

  return {
    opener,
    modal,

    initialFocus,
    tabOrder,
    returnFocus,
    returnToOpener: returnFocus === opener,

    maxOpenerTabs,
    timeoutMs,
    tabTimeoutMs,
    initialFocusStableMs,
    returnFocusStableMs,
  };
}

export function planSelectors(plan: ModalPlan): [field: string, selector: string][] {
  return [
    ["opener", plan.opener],
    ["modal", plan.modal],
    ["initialFocus", plan.initialFocus],
    ...plan.tabOrder.map((selector, index): [string, string] => [`tabOrder[${index}]`, selector]),
    ["returnFocus", plan.returnFocus],
  ];
}
