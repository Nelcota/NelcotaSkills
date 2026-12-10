import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { chromium } from "playwright";
import { renderToolbarAudit } from "../nelcota-design-system-audit/examples/react-toolbar.mts";

test("the installed React example uses the working project's dependencies", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "nelcota-react-audit-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const script = join(folder, "react-toolbar.mts");
  const output = join(folder, "toolbar.html");
  copyFileSync(new URL("../nelcota-design-system-audit/examples/react-toolbar.mts", import.meta.url), script);
  const result = spawnSync(process.execPath, [script, output], {
    encoding: "utf8", env: { ...process.env, REACT_DIR: "" }, timeout: 15_000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(output, "utf8"), renderToolbarAudit());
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
  const read = () => page.locator("[data-example]").evaluateAll((toolbars) =>
    toolbars.map((toolbar) => {
      const button = toolbar.querySelector<HTMLButtonElement>("button:last-child");
      if (!button) throw new Error("Missing Export button");

      return {
        key: toolbar.getAttribute("data-example"),
        inset: getComputedStyle(button).paddingInlineStart,
        gap: getComputedStyle(toolbar).columnGap,
        background: getComputedStyle(button).backgroundColor,
        disabled: button.disabled,
        busy: button.getAttribute("aria-busy"),
      };
    }),
  );

  const baseline = await read();
  assert.equal(baseline.length, 6);
  assert.ok(baseline.every(({ inset, gap }) => inset === "12px" && gap === "12px"));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.documentElement.style.setProperty("--space-3", "20px"));

  const changed = await read();
  assert.ok(changed.every(({ gap }) => gap === "20px"));
  assert.deepEqual(changed.map(({ inset }) => inset), ["12px", "20px", "12px", "20px", "12px", "20px"]);
  assert.ok(changed.filter(({ key }) => key?.startsWith("after-"))
    .every(({ background }) => background === "rgb(230, 238, 248)"));
  assert.deepEqual(changed.map(({ disabled }) => disabled), [false, false, true, true, true, true]);
  assert.deepEqual(changed.map(({ busy }) => busy), [null, null, null, null, "true", "true"]);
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
