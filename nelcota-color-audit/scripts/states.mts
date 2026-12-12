import { join } from "node:path";
import type { CDPSession, Page } from "playwright";
import {
  borderWidth,
  draftFor,
  focusCheck,
  indicatorExtent,
  insideOutline,
  inset,
} from "./checks.mts";
import type { Check } from "./checks.mts";
import type { Bin } from "./color.mts";
import type { Box, Chrome, ColorProbe, SampleRequest } from "./probe.mts";
import { filePart } from "./plan.mts";
import type { ColorPlan, StateName, Theme } from "./plan.mts";
import { backgrounds } from "./sampling.mts";
import { unmeasured } from "./state-targets.mts";
import type { RecordCheck, Target } from "./state-targets.mts";

type Audit = {
  page: Page;
  probe: ColorProbe;
  plan: ColorPlan;
  theme: Theme;
  outDir: string;
  add: RecordCheck;
};
type Baseline = { before: Chrome; bins: Record<string, Bin[]> };
type Interaction = {
  page: Page;
  probe: ColorProbe;
  target: Target;
  shown: { hit: boolean; box: Box };
  measure: (baseline?: Baseline) => Promise<void>;
  skip: (detail: string) => void;
  add: RecordCheck;
};

async function forcePseudo(cdp: CDPSession, probe: ColorProbe, id: number) {
  await probe.evaluate((probe, id) => probe.expose(id), id);
  try {
    const { result } = await cdp.send("Runtime.evaluate", {
      expression: "globalThis.__nelcotaColorTarget",
    });
    if (!result.objectId) throw new Error("The element could not be resolved for :active");
    await cdp.send("DOM.getDocument", { depth: 0 });
    const { nodeId } = await cdp.send("DOM.requestNode", { objectId: result.objectId });
    await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["active"] });
    return nodeId;
  } finally {
    await probe.evaluate((probe) => probe.expose(null));
  }
}

async function active({ page, probe, target, measure }: Interaction) {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    const nodeId = await forcePseudo(cdp, probe, target.id);
    try {
      await measure();
    } finally {
      await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: [] });
    }
  } finally {
    await cdp.detach();
  }
}

async function hover({ page, shown, skip, measure }: Interaction) {
  if (!shown.hit) return skip("Another element covers the center of this element.");
  const { x, y, width, height } = shown.box;
  await page.mouse.move(x + width / 2, y + height / 2);
  await measure();
}

async function focusVisible({ page, probe, target, skip, measure, add }: Interaction) {
  const { id, selector, label } = target;
  try {
    // Inactive controls are exempt only if they cannot receive focus.
    const inactive = await probe.evaluate((probe, id) => probe.inactive(id), id);
    if (inactive) {
      const { focused } = await probe.evaluate((probe, id) => probe.focus(id), id);
      if (!focused) {
        add(
          {
            kind: "focus-indicator",
            selector,
            label,
            status: "exempt",
            ratio: null,
            required: 3,
            detail: inactive,
          },
          "focus-visible",
          target.inScope,
        );
        return;
      }
      await probe.evaluate((probe) => probe.blur());
    }
    const before = await probe.evaluate((probe, id) => probe.chrome(id), id);
    const bins = await backgrounds(
      page,
      probe,
      [],
      [{ key: "focus:before", boxes: [inset(before.box, borderWidth(before.borders) + 1)] }],
    );
    const focus = await probe.evaluate((probe, id) => probe.focus(id), id);
    if (!focus.focused) return skip("The element did not receive focus.");
    if (!focus.focusVisible) return skip("The focused element does not match :focus-visible.");
    await measure({ before, bins });
  } finally {
    await probe.evaluate((probe) => probe.blur());
  }
}

const interactions = { active, hover, "focus-visible": focusVisible } satisfies Record<
  StateName,
  (interaction: Interaction) => Promise<void>
>;

async function saveEvidence(
  { page, plan, theme, outDir }: Audit,
  state: StateName,
  box: Box,
  added: Check[],
) {
  const first = added[0];
  const problems = added.filter(({ status }) => status === "failed" || status === "review");
  if (!first || !problems.length) return;
  const padding = 24;
  const viewport = page.viewportSize() ?? plan.viewport;
  const x = Math.max(0, box.x - padding);
  const y = Math.max(0, box.y - padding);
  const width = Math.min(viewport.width - x, box.width + 2 * padding);
  const height = Math.min(viewport.height - y, box.height + 2 * padding);
  if (width < 1 || height < 1) return;
  const evidence = join(outDir, `${filePart(theme.name)}-${state}-${first.index}.png`);
  await page.screenshot({ path: evidence, clip: { x, y, width, height }, animations: "disabled" });
  for (const check of problems) check.evidence = evidence;
}

async function measureState(audit: Audit, target: Target, state: StateName, baseline?: Baseline) {
  const { page, probe, plan, add } = audit;
  const before = baseline?.before;
  await page.waitForTimeout(50);

  const found = await probe.evaluate((probe, options) => probe.collect(options), {
    scope: plan.scope,
    ignore: plan.ignore,
    within: target.id,
    skip: [],
  });
  if (!before && !found.items.length) {
    // A discovered control with nothing to measure, such as a checkbox or an image link, is skipped.
    if (target.source === "auto") return;
    add(
      unmeasured(
        target,
        state,
        target.inScope
          ? "No text, field, or icon was found in the element."
          : "The element is outside the scope or ignored, so its text is not measured.",
      ),
      state,
    );
    return;
  }
  const after = await probe.evaluate((probe, id) => probe.chrome(id), target.id);
  const outlineRequest = before && insideOutline(after);
  const requests: SampleRequest[] = before
    ? [
        { key: "focus:ring", boxes: [after.box], ring: indicatorExtent(after) },
        { key: "focus:after", boxes: [inset(after.box, borderWidth(after.borders) + 1)] },
        ...(outlineRequest ? [outlineRequest] : []),
      ]
    : [];
  const bins = { ...baseline?.bins, ...(await backgrounds(page, probe, found.items, requests)) };

  const added = found.items.map((item) => add(draftFor(item, bins, plan), state));
  if (before) added.push(add(focusCheck(target, before, after, bins), state, target.inScope));
  await saveEvidence(audit, state, after.box, added);
}

async function auditState(audit: Audit, target: Target, state: StateName) {
  const { page, probe, add } = audit;
  const skip = (detail: string) => {
    add(unmeasured(target, state, detail), state);
  };
  await probe.evaluate((probe) => probe.blur());
  const shown = await probe.evaluate((probe, id) => probe.reveal(id), target.id);
  if (!shown.visible) return skip("The element is not visible.");
  await interactions[state]({
    page,
    probe,
    target,
    shown,
    add,
    skip,
    measure: (baseline) => measureState(audit, target, state, baseline),
  });
}

export async function auditStates(audit: Audit, targets: Target[]) {
  // Hover runs last because the pointer stays where it was moved.
  for (const hoverPass of [false, true]) {
    for (const target of targets) {
      for (const state of target.states) {
        if ((state === "hover") === hoverPass) await auditState(audit, target, state);
      }
    }
  }
}
