import { join } from "node:path";
import type { Browser, CDPSession, Page } from "playwright";
import { contrast, dominant, hex, isLargeText, measure, over, requiredRatio, round } from "./color.mts";
import type { Bin, Rgb, Rgba } from "./color.mts";
import { createColorProbe } from "./probe.mts";
import type { Box, BoundaryItem, Chrome, ColorProbe, IconItem, Item, Pending, SampleRequest, TextItem } from "./probe.mts";
import { filePart } from "./plan.mts";
import type { ColorPlan, StateName, Theme } from "./plan.mts";

export type Status = "passed" | "failed" | "review" | "exempt" | "unmeasured";
export type Kind = "text" | "placeholder" | "value" | "boundary" | "icon" | "focus-indicator";
export type Check = {
  index: number;
  theme: string;
  context: "page" | StateName;
  kind: Kind;
  selector: string;
  label: string;
  status: Status;
  ratio: number | null;
  required: number;
  typical?: number;
  foreground?: string;
  background?: string;
  large?: boolean;
  fontSize?: number;
  fontWeight?: number;
  detail?: string;
  evidence?: string;
};
type Draft = Omit<Check, "index" | "theme" | "context">;
type Target = { id: number; selector: string; label: string; states: StateName[]; represents: number; source: "plan" | "auto" };

const padding = 24;

/**
 * Paints a border, ring, or outline over the color that surrounds the element most, so the edge of a
 * neighboring element inside the sampled strip does not count as the adjacent color.
 */
function adjacent(color: Rgba, surrounding: Rgb) {
  const painted = over(color, surrounding);
  return { ratio: contrast(painted, surrounding), color: painted };
}

function inset(box: Box, by: number): Box {
  const width = Math.max(1, box.width - 2 * by);
  const height = Math.max(1, box.height - 2 * by);
  return { x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height };
}

function borderWidth(sides: { width: number }[]) {
  return Math.max(0, ...sides.map(({ width }) => width));
}

function verdict(ratio: number, required: number, uniform: boolean, typical: number, approximate: string[]): Status {
  if (ratio >= required) return "passed";
  if (!uniform && typical >= required) return "review";
  return approximate.length ? "review" : "failed";
}

function textCheck(item: TextItem, bins: Bin[] | undefined, plan: ColorPlan): Draft {
  const large = isLargeText(item.fontSize, item.fontWeight);
  const required = requiredRatio("text", large, plan.level);
  const base = {
    kind: item.kind, selector: item.selector, label: item.label, required,
    large, fontSize: item.fontSize, fontWeight: item.fontWeight,
  };
  if (item.unmeasured) return { ...base, status: "unmeasured", ratio: null, detail: item.unmeasured };
  const result = measure(item.color, bins, item.opacity, item.group);
  if (!result) return { ...base, status: "unmeasured", ratio: null, detail: "No background pixels were sampled." };

  const notes: string[] = [];
  let status = verdict(result.worst, required, result.uniform, result.typical, item.approximate);
  if (!result.uniform) notes.push(`The background varies; the median pixel gives ${round(result.typical)}:1.`);
  if (item.approximate.length) notes.push(`Approximate because of ${item.approximate.join(", ")}.`);
  if (item.exempt) {
    status = "exempt";
    notes.push(item.exempt);
  }
  return {
    ...base, status, ratio: round(result.worst), typical: round(result.typical),
    foreground: hex(result.foreground), background: hex(result.background),
    ...(notes.length && { detail: notes.join(" ") }),
  };
}

function boundaryCheck(item: BoundaryItem, bins: Record<string, Bin[]>): Draft {
  const base = { kind: "boundary" as const, selector: item.selector, label: item.label, required: 3 };
  const outer = bins[`${item.key}:outer`];
  const outerColor = dominant(outer);
  if (!outerColor) return { ...base, status: "unmeasured", ratio: null, detail: "No adjacent pixels were sampled." };

  const candidates: { name: string; ratio: number; color: Rgb }[] = [];
  for (const { side, width, style, color } of item.borders) {
    if (width < 0.5 || ["none", "hidden"].includes(style) || color[3] < 0.01) continue;
    const result = adjacent(color, outerColor);
    candidates.push({ name: `${side} border`, ...result });
  }
  for (const { color, spread, inset } of item.shadows) {
    if (inset || spread < 0.5 || color[3] < 0.01) continue;
    const result = adjacent(color, outerColor);
    candidates.push({ name: "box-shadow ring", ...result });
  }
  const fill = dominant(bins[`${item.key}:fill`]);
  if (fill) candidates.push({ name: "background", ratio: contrast(fill, outerColor), color: fill });

  const best = candidates.reduce<(typeof candidates)[number] | null>(
    (top, candidate) => !top || candidate.ratio > top.ratio ? candidate : top, null);
  if (!best) return { ...base, status: "unmeasured", ratio: null, detail: "No border, ring, or fill was found." };
  const status: Status = item.exempt ? "exempt" : best.ratio >= 3 ? "passed" : "failed";
  return {
    ...base, status, ratio: round(best.ratio), foreground: hex(best.color), background: hex(outerColor),
    detail: `The strongest edge is the ${best.name}.${item.exempt ? ` ${item.exempt}` : ""}`,
  };
}

function iconCheck(item: IconItem, bins: Bin[] | undefined): Draft {
  const base = { kind: "icon" as const, selector: item.selector, label: item.label, required: 3 };
  const results = item.paints.map((paint) => measure(paint, bins, 1, item.group)).filter((result) => result !== null);
  const best = results.reduce<(typeof results)[number] | null>(
    (top, result) => !top || result.worst > top.worst ? result : top, null);
  if (!best) {
    return { ...base, status: "unmeasured", ratio: null,
      detail: item.gradient ? "The icon uses a gradient or pattern paint." : "The icon has no measurable paint." };
  }
  const notes: string[] = [];
  let status: Status = best.worst >= 3 ? "passed" : item.approximate.length ? "review" : "failed";
  if (item.approximate.length) notes.push(`Approximate because of ${item.approximate.join(", ")}.`);
  if (item.exempt) {
    status = "exempt";
    notes.push(item.exempt);
  }
  return {
    ...base, status, ratio: round(best.worst), foreground: hex(best.foreground), background: hex(best.background),
    ...(notes.length && { detail: notes.join(" ") }),
  };
}

function indicatorExtent(chrome: Chrome) {
  const outline = chrome.outline.style !== "none" && chrome.outline.width > 0
    ? Math.max(0, chrome.outline.offset + chrome.outline.width) : 0;
  const spread = Math.max(0, ...chrome.shadows.filter(({ inset }) => !inset).map(({ spread }) => spread));
  return Math.ceil(Math.max(outline, spread)) + 1;
}

/**
 * A strip just inside an outline drawn within the element by a negative outline-offset, where it sits
 * on the element's own fill. Null when the outline reaches outside the border edge.
 */
function insideOutline(chrome: Chrome): SampleRequest | null {
  const { style, width, offset } = chrome.outline;
  if (["none", "auto"].includes(style) || width <= 0 || offset + width > 0) return null;
  return { key: "focus:outline", boxes: [chrome.box], ring: offset - 2 };
}

function sameIndicator(before: Chrome, after: Chrome) {
  return JSON.stringify([before.outline, before.shadows]) === JSON.stringify([after.outline, after.shadows]);
}

function focusCheck(target: Target, before: Chrome, after: Chrome, bins: Record<string, Bin[]>): Draft {
  const base = { kind: "focus-indicator" as const, selector: target.selector, label: target.label, required: 3 };
  const outer = bins["focus:ring"];
  const outerColor = dominant(outer);
  if (!outerColor) return { ...base, status: "unmeasured", ratio: null, detail: "No adjacent pixels were sampled." };

  if (!sameIndicator(before, after)) {
    const { outline } = after;
    if (outline.style === "auto" && outline.width > 0) {
      return { ...base, status: "passed", ratio: null, detail: "The browser's default focus ring is shown." };
    }
    const candidates: { name: string; ratio: number; color: Rgb; against: Rgb; where: string }[] = [];
    if (outline.style !== "none" && outline.width > 0 && outline.color[3] > 0.01) {
      // An outline drawn inside the element sits on the element's own fill, not on the pixels around it.
      const inner = insideOutline(after) ? dominant(bins["focus:outline"]) : null;
      const against = inner ?? outerColor;
      candidates.push({ name: `${outline.width}px outline`, ...adjacent(outline.color, against), against,
        where: inner ? "the element's fill inside it" : "the surrounding pixels" });
    }
    for (const { color, spread, inset } of after.shadows) {
      if (inset || spread < 0.5 || color[3] < 0.01) continue;
      candidates.push({ name: `${spread}px box-shadow ring`, ...adjacent(color, outerColor), against: outerColor,
        where: "the surrounding pixels" });
    }
    const best = candidates.reduce<(typeof candidates)[number] | null>(
      (top, candidate) => !top || candidate.ratio > top.ratio ? candidate : top, null);
    if (best) {
      return {
        ...base, status: best.ratio >= 3 ? "passed" : "failed", ratio: round(best.ratio),
        foreground: hex(best.color), background: hex(best.against),
        detail: `Measured the ${best.name} against ${best.where}.`,
      };
    }
  }

  // Without an outline or ring, the focused state must differ clearly from the unfocused one.
  const changes: { name: string; ratio: number; from: Rgb; to: Rgb }[] = [];
  const fillBefore = dominant(bins["focus:before"]);
  const fillAfter = dominant(bins["focus:after"]);
  if (fillBefore && fillAfter) {
    changes.push({ name: "background", ratio: contrast(fillBefore, fillAfter), from: fillBefore, to: fillAfter });
  }
  after.borders.forEach((side, index) => {
    const previous = before.borders[index];
    if (!previous || side.width < 0.5 || ["none", "hidden"].includes(side.style)) return;
    const from = over(previous.color, outerColor);
    const to = over(side.color, outerColor);
    changes.push({ name: `${side.side} border`, ratio: contrast(from, to), from, to });
  });
  const best = changes.reduce<(typeof changes)[number] | null>(
    (top, change) => !top || change.ratio > top.ratio ? change : top, null);
  const ratio = best?.ratio ?? 1;
  return {
    ...base, status: ratio >= 3 ? "passed" : "failed", ratio: round(ratio),
    ...(best && { foreground: hex(best.to), background: hex(best.from) }),
    detail: ratio >= 3
      ? `Focus changes the ${best?.name} by ${round(ratio)}:1.`
      : "Focus adds no outline or ring, and the control's colors change by less than 3:1.",
  };
}

function requestsFor(item: Item): SampleRequest[] {
  if (item.kind === "boundary") {
    const ring = Math.ceil(Math.max(0, ...item.shadows.filter(({ inset }) => !inset).map(({ spread }) => spread))) + 1;
    return [
      { key: `${item.key}:fill`, boxes: [inset(item.box, borderWidth(item.borders) + 1)] },
      { key: `${item.key}:outer`, boxes: [item.box], ring },
    ];
  }
  if (item.kind === "icon") return [{ key: item.key, boxes: [item.box] }];
  return [{ key: item.key, boxes: item.rects }];
}

function draftFor(item: Item, bins: Record<string, Bin[]>, plan: ColorPlan): Draft {
  if (item.kind === "boundary") return boundaryCheck(item, bins);
  if (item.kind === "icon") return iconCheck(item, bins[item.key]);
  return textCheck(item, bins[item.key], plan);
}

export async function auditColors(
  browser: Browser,
  url: string,
  plan: ColorPlan,
  { outDir }: { outDir: string },
) {
  const checks: Check[] = [];
  const notReached: (Pending & { theme: string })[] = [];
  const stateTargets: { theme: string; selector: string; label: string; states: StateName[]; represents: number; source: string }[] = [];
  const screens: { theme: string; count: number }[] = [];
  let error: string | null = null;

  function add(draft: Draft, theme: Theme, context: Check["context"]) {
    const check: Check = { index: checks.length + 1, theme: theme.name, context, ...draft };
    checks.push(check);
    return check;
  }

  async function capture(page: Page, probe: ColorProbe, iconIds: number[]) {
    await probe.evaluate((probe, ids) => probe.setHidden(true, ids), iconIds);
    try {
      const png = await page.screenshot({ animations: "disabled", caret: "hide" });
      await probe.evaluate((probe, data) => probe.loadBackground(data), png.toString("base64"));
    } finally {
      await probe.evaluate((probe) => probe.setHidden(false, []));
    }
  }

  /**
   * Samples the background of each item with all text hidden. Icons are hidden only in a second capture,
   * for their own samples, so text, fields, and focus indicators over an icon are measured against it.
   */
  async function backgrounds(page: Page, probe: ColorProbe, items: Item[], extra: SampleRequest[] = []) {
    const icons = items.filter((item) => item.kind === "icon");
    await capture(page, probe, []);
    const bins = await probe.evaluate((probe, requests) => probe.sample(requests),
      [...items.filter((item) => item.kind !== "icon").flatMap(requestsFor), ...extra]);
    if (icons.length) {
      await capture(page, probe, icons.map(({ id }) => id));
      Object.assign(bins, await probe.evaluate((probe, requests) => probe.sample(requests), icons.flatMap(requestsFor)));
    }
    return bins;
  }

  async function forcePseudo(cdp: CDPSession, probe: ColorProbe, id: number) {
    await probe.evaluate((probe, id) => probe.expose(id), id);
    try {
      const { result } = await cdp.send("Runtime.evaluate", { expression: "globalThis.__nelcotaColorTarget" });
      if (!result.objectId) throw new Error("The element could not be resolved for :active");
      await cdp.send("DOM.getDocument", { depth: 0 });
      const { nodeId } = await cdp.send("DOM.requestNode", { objectId: result.objectId });
      await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["active"] });
      return nodeId;
    } finally {
      await probe.evaluate((probe) => probe.expose(null));
    }
  }

  async function auditTheme(theme: Theme) {
    const context = await browser.newContext({
      viewport: plan.viewport, deviceScaleFactor: 1, colorScheme: theme.colorScheme, reducedMotion: "reduce",
    });
    context.setDefaultTimeout(plan.timeoutMs);
    try {
      const page = await context.newPage();
      await page.goto(url, { waitUntil: "load", timeout: 30_000 });
      if (theme.htmlClass || Object.keys(theme.htmlAttributes).length) {
        await page.evaluate(({ htmlClass, htmlAttributes }) => {
          if (htmlClass) document.documentElement.classList.add(htmlClass);
          for (const [name, value] of Object.entries(htmlAttributes)) document.documentElement.setAttribute(name, value);
        }, theme);
      }
      if (plan.waitFor) await page.locator(plan.waitFor).first().waitFor({ state: "visible" });
      if (plan.settleMs) await page.waitForTimeout(plan.settleMs);

      const probe = await createColorProbe(page);
      await probe.evaluate((probe) => probe.freezeTransitions());
      const options = { scope: plan.scope, ignore: plan.ignore };

      // Page pass: every screen in the default state.
      const measured = new Set<string>();
      const pending = new Map<string, Pending>();
      let count = 0;
      async function measureScreen(name: string) {
        await page.waitForTimeout(100);
        const found = await probe.evaluate((probe, options) => probe.collect(options),
          { ...options, within: null, skip: [...measured] });
        for (const item of found.pending) pending.set(item.key, item);
        if (!found.items.length) return;

        const bins = await backgrounds(page, probe, found.items);
        const marks: { box: Box; label: string; right: boolean }[] = [];
        const added: Check[] = [];
        for (const item of found.items) {
          measured.add(item.key);
          pending.delete(item.key);
          const check = add(draftFor(item, bins, plan), theme, "page");
          added.push(check);
          if (check.status === "failed" || check.status === "review") marks.push({ box: item.box, label: String(check.index), right: item.kind === "boundary" });
        }
        if (marks.length) {
          const evidence = join(outDir, `${filePart(theme.name)}-${name}.png`);
          await probe.evaluate((probe, marks) => probe.overlay(marks), marks);
          await page.screenshot({ path: evidence, animations: "disabled" });
          await probe.evaluate((probe) => probe.clearOverlay());
          for (const check of added) {
            if (check.status === "failed" || check.status === "review") check.evidence = evidence;
          }
        }
      }

      for (let screen = 0; screen < plan.maxScreens; screen++) {
        const { moved } = await probe.evaluate((probe, screen) => probe.scrollToScreen(screen), screen);
        if (!moved) break;
        count++;
        await measureScreen(`screen-${screen + 1}`);
      }
      // Text taller than the overlap between screens is cut off on both sides of a screen edge.
      // Positions halfway between screens show it whole when it is up to about half a screen tall.
      let lastY: number | null = null;
      for (let screen = 0; screen < count - 1; screen++) {
        if (![...pending.values()].some(({ reason }) => reason === "offscreen")) break;
        const { y } = await probe.evaluate((probe, screen) => probe.scrollToScreen(screen), screen + 0.5);
        if (y === lastY) break;
        lastY = y;
        await measureScreen(`screen-${screen + 1}-${screen + 2}`);
      }
      screens.push({ theme: theme.name, count });
      for (const item of pending.values()) {
        if (!measured.has(item.key)) notReached.push({ ...item, theme: theme.name });
      }

      // State pass: hover, focus-visible, and active on planned and discovered targets.
      const targets: Target[] = [];
      for (const { selector, states } of plan.states) {
        const locator = page.locator(selector);
        const matches = await locator.count();
        if (matches !== 1) {
          add({ kind: states.includes("focus-visible") ? "focus-indicator" : "text", selector, label: "",
            status: "unmeasured", ratio: null, required: 3,
            detail: `The selector matched ${matches} elements; states need exactly one.` }, theme, states[0]!);
          continue;
        }
        const handle = await locator.elementHandle();
        const registered = await probe.evaluate((probe, element) => probe.register(element!), handle);
        await handle?.dispose();
        targets.push({ ...registered, selector, states, represents: 1, source: "plan" });
      }
      if (plan.autoStates && plan.maxAutoStates > 0) {
        const candidates = await probe.evaluate((probe, { scope, ignore, max }) => probe.candidates(scope, ignore, max),
          { ...options, max: plan.maxAutoStates });
        for (const candidate of candidates) {
          if (targets.some(({ id }) => id === candidate.id)) continue;
          targets.push({ ...candidate, states: ["focus-visible", "hover"], source: "auto" });
        }
      }
      for (const { selector, label, states, represents, source } of targets) {
        stateTargets.push({ theme: theme.name, selector, label, states, represents, source });
      }

      const cdp = await context.newCDPSession(page);
      await cdp.send("DOM.enable");
      await cdp.send("CSS.enable");
      // Hover last: the pointer stays where it was moved.
      for (const pass of [["active", "focus-visible"], ["hover"]] as StateName[][]) {
        for (const target of targets) {
          for (const state of target.states.filter((state) => pass.includes(state))) {
            await auditState(page, probe, cdp, theme, target, state);
          }
        }
      }
    } finally {
      await context.close();
    }
  }

  async function auditState(page: Page, probe: ColorProbe, cdp: CDPSession, theme: Theme, target: Target, state: StateName) {
    const unmeasured = (detail: string) => add({
      kind: state === "focus-visible" ? "focus-indicator" : "text", selector: target.selector, label: target.label,
      status: "unmeasured", ratio: null, required: state === "focus-visible" ? 3 : 4.5, detail,
    }, theme, state);

    await probe.evaluate((probe) => probe.blur());
    const shown = await probe.evaluate((probe, id) => probe.reveal(id), target.id);
    if (!shown.visible) return unmeasured("The element is not visible.");
    if (state === "hover" && !shown.hit) return unmeasured("Another element covers the center of this element.");

    let before: Chrome | null = null;
    const focusBins: Record<string, Bin[]> = {};
    if (state === "focus-visible") {
      // WCAG 2.4.7 exempts no control that can take focus, inactive or not: only one that cannot is exempt.
      const inactive = await probe.evaluate((probe, id) => probe.inactive(id), target.id);
      if (inactive) {
        const { focused } = await probe.evaluate((probe, id) => probe.focus(id), target.id);
        await probe.evaluate((probe) => probe.blur());
        if (!focused) {
          return add({ kind: "focus-indicator", selector: target.selector, label: target.label,
            status: "exempt", ratio: null, required: 3, detail: inactive }, theme, state);
        }
      }
      before = await probe.evaluate((probe, id) => probe.chrome(id), target.id);
      Object.assign(focusBins, await backgrounds(page, probe, [],
        [{ key: "focus:before", boxes: [inset(before.box, borderWidth(before.borders) + 1)] }]));
    }

    let forced: number | null = null;
    try {
      if (state === "hover") {
        await page.mouse.move(shown.box.x + shown.box.width / 2, shown.box.y + shown.box.height / 2);
      } else if (state === "active") {
        forced = await forcePseudo(cdp, probe, target.id);
      } else {
        const focus = await probe.evaluate((probe, id) => probe.focus(id), target.id);
        if (!focus.focused) return unmeasured("The element did not receive focus.");
        if (!focus.focusVisible) return unmeasured("The focused element does not match :focus-visible.");
      }
      await page.waitForTimeout(50);

      const found = await probe.evaluate((probe, options) => probe.collect(options),
        { scope: plan.scope, ignore: plan.ignore, within: target.id, skip: [] });
      if (!before && !found.items.length) {
        // A discovered control with nothing to measure, such as a checkbox or an image link, is skipped.
        if (target.source === "auto") return;
        const scoped = await probe.evaluate((probe, { id, scope, ignore }) => probe.scoped(id, scope, ignore),
          { id: target.id, scope: plan.scope, ignore: plan.ignore });
        return unmeasured(scoped ? "No text, field, or icon was found in the element."
          : "The element is outside the scope or ignored, so its text is not measured.");
      }
      const after = await probe.evaluate((probe, id) => probe.chrome(id), target.id);
      const outlineRequest = before && insideOutline(after);
      const requests: SampleRequest[] = before ? [
        { key: "focus:ring", boxes: [after.box], ring: indicatorExtent(after) },
        { key: "focus:after", boxes: [inset(after.box, borderWidth(after.borders) + 1)] },
        ...outlineRequest ? [outlineRequest] : [],
      ] : [];
      const bins = { ...focusBins, ...await backgrounds(page, probe, found.items, requests) };

      const added = found.items.map((item) => add(draftFor(item, bins, plan), theme, state));
      if (before) added.push(add(focusCheck(target, before, after, bins), theme, state));

      if (added.some(({ status }) => status === "failed" || status === "review")) {
        const viewport = page.viewportSize() ?? plan.viewport;
        const x = Math.max(0, after.box.x - padding);
        const y = Math.max(0, after.box.y - padding);
        const width = Math.min(viewport.width - x, after.box.width + 2 * padding);
        const height = Math.min(viewport.height - y, after.box.height + 2 * padding);
        if (width >= 1 && height >= 1) {
          const evidence = join(outDir, `${filePart(theme.name)}-${state}-${added[0]!.index}.png`);
          await page.screenshot({ path: evidence, clip: { x, y, width, height }, animations: "disabled" });
          for (const check of added) {
            if (check.status === "failed" || check.status === "review") check.evidence = evidence;
          }
        }
      }
    } finally {
      if (forced !== null) await cdp.send("CSS.forcePseudoState", { nodeId: forced, forcedPseudoClasses: [] });
      if (state === "focus-visible") await probe.evaluate((probe) => probe.blur());
    }
  }

  try {
    for (const theme of plan.themes) await auditTheme(theme);
  } catch (caught) {
    error = caught instanceof Error ? caught.message : String(caught);
  }

  const statuses = ["passed", "failed", "review", "exempt", "unmeasured"] as const;
  const summary = Object.fromEntries(statuses.map((status) =>
    [status, checks.filter((check) => check.status === status).length])) as Record<Status, number>;

  return {
    summary,
    coverage: {
      screens,
      stateTargets,
      notReachedCount: notReached.length,
      notReached: notReached.slice(0, 30),
    },
    checks,
    error,
  };
}
