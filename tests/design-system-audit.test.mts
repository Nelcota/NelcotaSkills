import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { chromium } from "playwright";
import { renderToolbarAudit } from "../nelcota-design-system-audit/examples/react-toolbar.mts";

test("the installed React example validates arguments before resolving React", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "nelcota-react-audit-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const script = join(folder, "react-toolbar.mts");
  copyFileSync(new URL("../nelcota-design-system-audit/examples/react-toolbar.mts", import.meta.url), script);
  for (const args of [[], ["--reference"], ["--unknown"], ["one.html", "two.html"]]) {
    const result = spawnSync(process.execPath, [script, ...args], {
      cwd: folder, encoding: "utf8", env: { ...process.env, REACT_DIR: "", NODE_PATH: "" }, timeout: 15_000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, 2, result.stderr);
    assert.equal(result.stderr, "usage: node react-toolbar.mts [--reference] <output.html>\n");
  }
});

test("the installed React example renders both pages with the working project's dependencies", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "nelcota-react-audit-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const script = join(folder, "react-toolbar.mts");
  copyFileSync(new URL("../nelcota-design-system-audit/examples/react-toolbar.mts", import.meta.url), script);
  for (const referenceOnly of [false, true]) {
    const output = join(folder, referenceOnly ? "reference.html" : "toolbar.html");
    const args = referenceOnly ? ["--reference", output] : [output];
    const result = spawnSync(process.execPath, [script, ...args], {
      encoding: "utf8", env: { ...process.env, REACT_DIR: "" }, timeout: 15_000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(readFileSync(output, "utf8"), renderToolbarAudit({ referenceOnly }));
  }
});

test("the filter panel example traces token, breakpoint and variant changes", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  const url = new URL("../nelcota-design-system-audit/examples/filter-panel.html", import.meta.url);
  await page.goto(url.href);

  const measure = () =>
    page.locator("[data-example]").evaluateAll((sections) =>
      sections.map((section) => {
        const panel = section.querySelector(".panel");
        const toolbar = section.querySelector(".toolbar");
        const button = section.querySelector("[data-action='export']");
        if (!panel || !toolbar || !button) throw new Error("Incomplete audit example");
        return {
          padding: getComputedStyle(panel).paddingInlineStart,
          gap: getComputedStyle(toolbar).columnGap,
          background: getComputedStyle(button).backgroundColor,
        };
      }),
    );

  assert.deepEqual(await measure(), [
    { padding: "14px", gap: "8px", background: "rgb(20, 63, 133)" },
    { padding: "16px", gap: "8px", background: "rgb(237, 242, 249)" },
  ]);

  await page.setViewportSize({ width: 390, height: 844 });
  assert.deepEqual(await measure(), [
    { padding: "12px", gap: "8px", background: "rgb(20, 63, 133)" },
    { padding: "12px", gap: "8px", background: "rgb(237, 242, 249)" },
  ]);

  await page.evaluate(() => document.documentElement.style.setProperty("--toolbar-gap", "12px"));
  assert.deepEqual(
    (await measure()).map(({ gap }) => gap),
    ["8px", "12px"],
  );
});

test("the React snapshots show the shared variant in ready, disabled, and loading states", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());

  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  await page.setContent(renderToolbarAudit());
  const read = () => page.locator("[data-example]").evaluateAll((toolbars) => {
    const inspect = (button: HTMLButtonElement) => {
      const style = getComputedStyle(button);
      return {
        visible: button.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
        label: button.innerText,
        intent: button.dataset.intent,
        size: button.dataset.size,
        inset: style.paddingInlineStart,
        background: style.backgroundColor,
        disabled: button.disabled,
        busy: button.getAttribute("aria-busy"),
      };
    };
    return toolbars.map((toolbar) => ({
      key: toolbar.getAttribute("data-example"),
      gap: getComputedStyle(toolbar).columnGap,
      buttons: [...toolbar.querySelectorAll("button")].map(inspect),
    }));
  });

  const primary = { intent: "primary", size: "regular", background: "rgb(33, 71, 132)" };
  const secondary = { intent: "secondary", size: "compact", background: "rgb(230, 238, 248)" };
  const expected = (spacing: string) => ["ready", "disabled", "loading"].flatMap((state) =>
    ["before", "after"].map((phase) => ({
      key: `${phase}-${state}`,
      gap: spacing,
      buttons: [
        { ...primary, visible: true, label: "Apply filters", inset: "16px", disabled: false, busy: null },
        {
          ...(phase === "before" ? primary : secondary),
          visible: true,
          label: state === "loading" ? "Exporting…" : "Export",
          inset: phase === "before" ? "12px" : spacing,
          disabled: state !== "ready",
          busy: state === "loading" ? "true" : null,
        },
      ],
    })),
  );

  assert.deepEqual(await read(), expected("12px"));
  await page.setViewportSize({ width: 390, height: 844 });
  assert.deepEqual(await read(), expected("12px"));
  await page.evaluate(() => document.documentElement.style.setProperty("--space-3", "20px"));
  assert.deepEqual(await read(), expected("20px"));
});

test("a toolbar alias follows its local scope and is lost outside that scope", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(renderToolbarAudit());

  const { inherited, scoped, portaledInset, sameVariant } = await page.locator('[data-example="after-ready"]').evaluate((toolbar) => {
    if (!(toolbar instanceof HTMLElement)) throw new Error("Missing toolbar");
    const button = toolbar.querySelector("button:last-child");
    if (!button) throw new Error("Missing Export button");

    const read = () => {
      const style = getComputedStyle(button);
      return {
        primitive: style.getPropertyValue("--space-3").trim(),
        alias: style.getPropertyValue("--button-compact-inset").trim(),
        inset: style.paddingInlineStart,
        gap: getComputedStyle(toolbar).columnGap,
      };
    };

    toolbar.style.setProperty("--space-3", "20px");
    const inherited = read();
    toolbar.style.setProperty("--button-compact-inset", "var(--space-3)");
    const copy = button.cloneNode(true);
    if (!(copy instanceof Element)) throw new Error("Missing portal fixture");
    document.body.append(copy);
    return {
      inherited, scoped: read(), portaledInset: getComputedStyle(copy).paddingInlineStart,
      sameVariant: copy.getAttribute("data-size") === button.getAttribute("data-size"),
    };
  });

  assert.deepEqual(inherited, { primitive: "20px", alias: "12px", inset: "12px", gap: "12px" });
  assert.deepEqual(scoped, { primitive: "20px", alias: "20px", inset: "20px", gap: "12px" });
  assert.equal(sameVariant, true);
  assert.equal(portaledInset, "12px");
});

test("the rendered toolbar gap runs horizontally on one line and vertically after wrapping", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  await page.setContent(renderToolbarAudit());

  const measure = () => page.locator('[data-example="after-ready"]').evaluate((toolbar) => {
    const [apply, exportButton] = toolbar.querySelectorAll("button");
    if (!apply || !exportButton) throw new Error("Missing toolbar controls");
    const first = apply.getBoundingClientRect();
    const second = exportButton.getBoundingClientRect();
    const style = getComputedStyle(toolbar);
    return { horizontal: second.left - first.right, vertical: second.top - first.bottom,
      columnGap: style.columnGap, rowGap: style.rowGap };
  });

  const desktop = await measure();
  assert.equal(desktop.horizontal, 12);
  assert.ok(desktop.vertical < 0);

  await page.setViewportSize({ width: 260, height: 844 });
  const wrapped = await measure();
  assert.equal(wrapped.vertical, 12);
  assert.ok(wrapped.horizontal < 0);
  assert.deepEqual([desktop.columnGap, desktop.rowGap], [wrapped.columnGap, wrapped.rowGap]);
});

test("traces the separate block and inline longhands of a composed button", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(renderToolbarAudit());

  const read = () => page.locator('[data-example$="-ready"] button:last-child').evaluateAll((buttons) =>
    buttons.map((button) => {
      const style = getComputedStyle(button);
      return [style.paddingBlockStart, style.paddingBlockEnd, style.paddingInlineStart, style.paddingInlineEnd];
    }));

  assert.deepEqual(await read(), [["8px", "8px", "12px", "12px"], ["8px", "8px", "12px", "12px"]]);
  await page.evaluate(() => document.documentElement.style.setProperty("--space-2", "10px"));
  assert.deepEqual(await read(), [["10px", "10px", "12px", "12px"], ["10px", "10px", "12px", "12px"]]);
  await page.evaluate(() => document.documentElement.style.setProperty("--space-3", "20px"));
  assert.deepEqual(await read(), [["10px", "10px", "12px", "12px"], ["10px", "10px", "20px", "20px"]]);
});

test("distinguishes fallback, invalid substitution, registered initial value and important layer precedence", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(new URL("../nelcota-design-system-audit/examples/filter-panel.html", import.meta.url).href);
  const samples = page.locator(".token-samples p");
  const read = () => samples.evaluateAll((elements) =>
    elements.map((element) => getComputedStyle(element).paddingInlineStart));
  const layerWinner = page.locator("#layered-button");

  assert.deepEqual(await read(), ["14px", "0px", "8px"]);
  assert.equal(await page.locator(".token-samples").evaluate((element) =>
    getComputedStyle(element).getPropertyValue("--registered-inset").trim()), "20px");
  assert.equal(await layerWinner.evaluate((element) => getComputedStyle(element).paddingInlineStart), "12px");
  await page.evaluate(() => document.documentElement.style.setProperty("--space-3", "19px"));
  assert.deepEqual(await read(), ["14px", "0px", "8px"]);
  assert.equal(await layerWinner.evaluate((element) => getComputedStyle(element).paddingInlineStart), "19px");

  await samples.evaluateAll((elements) => {
    for (const element of elements) {
      if (!(element instanceof HTMLElement)) throw new Error("Missing token example");
      const token = element.matches(".registered-token") ? "--registered-inset" : "--audit-inset";
      element.style.setProperty(token, "6px");
    }
  });
  assert.deepEqual(await read(), ["6px", "6px", "6px"]);
});

test("compares the rendered variant across viewport, container, theme and state boundaries", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());
  const page = await browser.newPage();
  const baseline = await browser.newPage();
  await page.setContent(renderToolbarAudit());
  await baseline.setContent(renderToolbarAudit({ referenceOnly: true }));

  const read = (target: typeof page) => target.locator("[data-audit-case]").evaluateAll((cases) =>
    cases.map((section) => {
      const actions = section.querySelector(".comparison-actions");
      const reference = section.querySelector(".comparison-reference button");
      const subject = section.querySelector(".comparison-subject button");
      if (!actions || !reference || !subject) throw new Error("Incomplete rendered variant comparison");
      const styles = (button: Element) => {
        const style = getComputedStyle(button);
        return { inset: style.paddingInlineStart, background: style.backgroundColor };
      };
      const variant = (button: Element) =>
        ["data-intent", "data-size", "aria-busy"].map((attribute) => button.getAttribute(attribute));
      return {
        id: section.getAttribute("data-audit-case"), width: actions.getBoundingClientRect().width,
        reference: styles(reference), subject: styles(subject),
        referenceVariant: variant(reference), subjectVariant: variant(subject),
      };
    }));

  for (const width of [390, 639, 640, 699, 700, 1024]) {
    for (const target of [page, baseline]) await target.setViewportSize({ width, height: 844 });
    const cases = await read(page);
    const controls = await read(baseline);
    assert.equal(controls.length, 4);
    for (const control of controls) {
      assert.deepEqual(control.subject, control.reference);
      assert.deepEqual(control.subjectVariant, control.referenceVariant);
    }
    const [affected, ...otherControls] = controls;
    assert.equal(affected?.id, "compare-dark-narrow-loading");
    assert.deepEqual(affected.subjectVariant, ["secondary", "compact", "true"]);
    assert.deepEqual(affected.reference, { inset: "12px", background: "rgb(44, 69, 104)" });
    const expectedSubject = width >= 640 && width < 700
      ? { inset: "24px", background: "rgb(33, 71, 132)" }
      : affected.reference;
    assert.deepEqual(cases, [{ ...affected, subject: expectedSubject }, ...otherControls]);
    if (width >= 639) assert.deepEqual(cases.map(({ width }) => width), [320, 320, 400, 320]);
  }

  for (const target of [page, baseline]) {
    await target.setViewportSize({ width: 640, height: 844 });
    await target.locator(".comparison-actions").first().evaluate((element) => {
      if (!(element instanceof HTMLElement)) throw new Error("Missing query container");
      element.style.inlineSize = "321px";
    });
  }
  const [aboveContainerBoundary] = await read(page);
  assert.equal(aboveContainerBoundary?.width, 321);
  assert.deepEqual(aboveContainerBoundary, (await read(baseline))[0]);
});

test("the independent reference exposes a screen rule that affects both buttons on the audited page", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());
  const viewport = { width: 700, height: 844 };
  const page = await browser.newPage({ viewport });
  const baseline = await browser.newPage({ viewport });
  await page.setContent(renderToolbarAudit());
  await baseline.setContent(renderToolbarAudit({ referenceOnly: true }));

  const insets = (target: typeof page) => target.locator('[data-audit-case="compare-dark-narrow-loading"] button')
    .evaluateAll((buttons) => buttons.map((button) => getComputedStyle(button).paddingInlineStart));
  assert.deepEqual(await insets(page), ["12px", "12px"]);
  const override = await page.addStyleTag({
    content: '@layer screen { [data-audit-theme="dark"] .button[aria-busy="true"] { padding-inline: 24px } }',
  });
  assert.deepEqual(await insets(page), ["24px", "24px"]);
  assert.deepEqual(await insets(baseline), ["12px", "12px"]);
  await override.evaluate((element) => {
    element.parentNode?.removeChild(element);
  });
  assert.deepEqual(await insets(page), await insets(baseline));
});

test("disabling the winning screen rule returns the wrapper to the shared reference", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 640, height: 844 } });
  await page.setContent(renderToolbarAudit());

  const affected = page.locator('[data-audit-case="compare-dark-narrow-loading"]');
  const read = () => affected.evaluate((section) => {
    const styles = (selector: string) => {
      const button = section.querySelector(selector);
      if (!button) throw new Error(`Missing ${selector}`);
      const style = getComputedStyle(button);
      return { inset: style.paddingInlineStart, background: style.backgroundColor };
    };
    return { reference: styles(".comparison-reference button"), subject: styles(".comparison-subject button") };
  });

  const before = await read();
  assert.deepEqual(before.subject, { inset: "24px", background: "rgb(33, 71, 132)" });
  assert.deepEqual(before.reference, { inset: "12px", background: "rgb(44, 69, 104)" });

  // Disable the declarations of the winning rule, as unchecking them in DevTools Styles would.
  const disabled = await page.evaluate(() => {
    const find = (rules: CSSRuleList): CSSStyleRule | undefined => {
      for (const rule of rules) {
        if (rule instanceof CSSStyleRule && rule.selectorText.includes(".comparison-subject")) return rule;
        const nested = rule instanceof CSSGroupingRule ? find(rule.cssRules) : undefined;
        if (nested) return nested;
      }
      return undefined;
    };
    const rule = [...document.styleSheets].map((sheet) => find(sheet.cssRules)).find(Boolean);
    if (!rule) return [];
    const properties = [...rule.style];
    for (const property of properties) rule.style.removeProperty(property);
    return properties;
  });
  assert.ok(["padding-inline-start", "padding-inline-end", "background-color"]
    .every((property) => disabled.includes(property)), disabled.join(", "));

  const after = await read();
  assert.deepEqual(after.subject, after.reference);
  assert.deepEqual(after.reference, before.reference);
});

test("opens both overlays and measures tokens at their actual DOM mounts", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(new URL("../nelcota-design-system-audit/examples/filter-panel.html", import.meta.url).href);
  const scoped = page.locator("#scoped-overlay");
  const mounted = page.locator("#body-overlay");
  const read = (overlay: typeof scoped) => overlay.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      open: element.matches(":popover-open"), body: element.parentElement === document.body,
      scopedToken: style.getPropertyValue("--overlay-inset").trim(), padding: style.paddingInlineStart,
    };
  });
  assert.equal((await read(mounted)).body, false);
  await page.getByRole("button", { name: "Open scoped overlay" }).click();
  assert.deepEqual(await read(scoped), { open: true, body: false, scopedToken: "20px", padding: "20px" });
  await page.keyboard.press("Escape");
  assert.equal((await read(scoped)).open, false);
  await page.getByRole("button", { name: "Open body-mounted overlay" }).click();
  assert.equal(await mounted.count(), 1);
  assert.deepEqual(await read(mounted), { open: true, body: true, scopedToken: "", padding: "12px" });
  await page.keyboard.press("Escape");
  assert.equal((await read(mounted)).open, false);
});

test("the panel override starts at the 640 px boundary and the important layer rule hides the screen rule", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(new URL("../nelcota-design-system-audit/examples/filter-panel.html", import.meta.url).href);

  const panels = () => page.locator("[data-example] .panel").evaluateAll((elements) =>
    elements.map((element) => {
      const style = getComputedStyle(element);
      return [style.paddingInlineStart, style.paddingBlockStart];
    }));
  await page.setViewportSize({ width: 639, height: 800 });
  assert.deepEqual(await panels(), [["12px", "12px"], ["12px", "12px"]]);
  await page.setViewportSize({ width: 640, height: 800 });
  assert.deepEqual(await panels(), [["14px", "16px"], ["16px", "16px"]]);

  const layered = page.locator("#layered-button");
  const inset = () => layered.evaluate((element) => getComputedStyle(element).paddingInlineStart);
  assert.equal(await inset(), "12px");
  const winning = await page.evaluate(() => {
    const find = (rules: CSSRuleList): CSSStyleRule | undefined => {
      for (const rule of rules) {
        if (rule instanceof CSSStyleRule && rule.selectorText === ":where(.layered-button)") return rule;
        const nested = rule instanceof CSSGroupingRule ? find(rule.cssRules) : undefined;
        if (nested) return nested;
      }
      return undefined;
    };
    const rule = [...document.styleSheets].map((sheet) => find(sheet.cssRules)).find(Boolean);
    if (!rule) return "";
    const value = rule.style.getPropertyValue("padding-inline");
    rule.style.removeProperty("padding-inline");
    return value;
  });
  assert.equal(winning, "var(--space-3)");
  assert.equal(await inset(), "24px");
});
