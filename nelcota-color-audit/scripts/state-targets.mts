import type { Page } from "playwright";
import type { Check, Draft } from "./checks.mts";
import type { ColorPlan, StateName } from "./plan.mts";
import type { ColorProbe } from "./probe.mts";

export type Target = {
  id: number;
  selector: string;
  label: string;
  states: StateName[];
  represents: number;
  source: "plan" | "auto";
  inScope: boolean;
};
export type RecordCheck = (draft: Draft, context: Check["context"], inScope?: boolean) => Check;

export function unmeasured(
  target: Pick<Target, "selector" | "label">,
  state: StateName,
  detail: string,
): Draft {
  const focus = state === "focus-visible";
  return {
    kind: focus ? "focus-indicator" : "text",
    selector: target.selector,
    label: target.label,
    status: "unmeasured",
    ratio: null,
    required: focus ? 3 : 4.5,
    detail,
  };
}

export async function discoverTargets(
  page: Page,
  probe: ColorProbe,
  plan: ColorPlan,
  add: RecordCheck,
) {
  const targets: Target[] = [];
  const planned = new Map<number, Set<StateName>>();

  // Selectors can alias the same element. Explicit checks take priority for each individual state.
  function include(target: Target) {
    const seen = planned.get(target.id) ?? new Set<StateName>();
    planned.set(target.id, seen);
    const states = target.states.filter((state) => {
      if (seen.has(state)) return false;
      seen.add(state);
      return true;
    });
    if (states.length) targets.push({ ...target, states });
  }

  for (const { selector, states } of plan.states) {
    const locator = page.locator(selector);
    const matches = await locator.count();
    if (matches !== 1) {
      const detail = `The selector matched ${matches} elements and needs exactly one.`;
      for (const state of states) add(unmeasured({ selector, label: "" }, state, detail), state);
      continue;
    }
    const handle = await locator.elementHandle();
    try {
      const registered = await probe.evaluate(
        (probe, { element, scope, ignore }) => probe.register(element, scope, ignore),
        { element: handle!, scope: plan.scope, ignore: plan.ignore },
      );
      include({ ...registered, selector, states, represents: 1, source: "plan" });
    } finally {
      await handle?.dispose();
    }
  }
  if (plan.autoStates && plan.maxAutoStates > 0) {
    const candidates = await probe.evaluate(
      (probe, { scope, ignore, max }) => probe.candidates(scope, ignore, max),
      { scope: plan.scope, ignore: plan.ignore, max: plan.maxAutoStates },
    );
    for (const candidate of candidates) {
      include({ ...candidate, states: ["focus-visible", "hover"], source: "auto", inScope: true });
    }
  }
  return targets;
}
