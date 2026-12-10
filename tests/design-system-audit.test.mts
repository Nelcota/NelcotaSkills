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

test("the React example preserves state while replacing the override with a shared variant", async (t) => {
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
