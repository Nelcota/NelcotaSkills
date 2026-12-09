import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";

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
