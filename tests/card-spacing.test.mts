import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";
import type { Page } from "playwright";
import { probeSource } from "../nelcota-gridlines/scripts/probe.mts";
import type { GridlinesOptions, GridlinesReport } from "../nelcota-gridlines/scripts/probe.mts";

const gallery = new URL("../nelcota-gridlines/examples/card-gallery.html", import.meta.url);
const rules = (gap: number) => [
  { selector: ".gallery", row: gap },
  { selector: ".cards", row: gap, column: gap },
];
const measure = (page: Page, options: GridlinesOptions) =>
  page.evaluate((opts) => window.__gridlines(opts), options);
const gapsFrom = (reports: GridlinesReport[], container: string) => {
  const spacing = reports.find((r) => r.container === container)?.spacing;
  assert.ok(spacing, `Missing spacing report for ${container}`);
  return spacing.gaps;
};

test("opt-in checks for rendered card gaps", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(gallery.href);
  await page.addScriptTag({ content: probeSource() });

  await t.test("keeps the default alignment report", async () => {
    const reports = await measure(page, { draw: false });

    assert.ok(reports.length);
    assert.ok(reports.every((r) => !("spacing" in r)));
  });

  await t.test("reports a margin added to the CSS gap", async () => {
    // The second group has a single row at this width, so its row rule has nothing to measure.
    const { diagnostics } = await page.evaluate((opts) => window.__gridlinesAudit(opts), {
      draw: false, spacing: rules(20),
    });
    assert.deepEqual(diagnostics, [{ source: "SPACING", selector: "Second group", reason: "no measurable row pairs in" }]);
    const reports = await measure(page, { spacing: rules(20) });

    assert.deepEqual(gapsFrom(reports, "Card gallery"), [
      {
        axis: "row",
        physicalAxis: "y",
        px: 32,
        expected: 20,
        from: "First group [1]",
        to: "Second group [2]",
        miss: true,
      },
    ]);
    const first = gapsFrom(reports, "First group");
    assert.deepEqual(
      first.map((g) => [g.axis, g.px, g.miss]),
      [
        ["row", 20, false],
        ["row", 20, false],
        ["column", 20, false],
        ["column", 20, false],
      ],
    );
    const magentaMarks = await page.locator("[data-gridline]").evaluateAll((marks) =>
      marks.flatMap((mark) => {
        if (!(mark instanceof HTMLElement) || mark.style.borderLeftColor !== "rgb(217, 70, 239)") {
          return [];
        }

        const { top, left, height } = mark.style;
        return [{ top, left, height }];
      }),
    );
    const [firstGroup, secondGroup] = await page
      .locator(".gallery > .cards")
      .evaluateAll((groups) =>
        groups.map((group) => {
          const { left, right, bottom } = group.getBoundingClientRect();
          return { left, right, bottom };
        }),
      );
    assert.ok(firstGroup && secondGroup);
    const overlapLeft = Math.max(firstGroup.left, secondGroup.left);
    const overlapRight = Math.min(firstGroup.right, secondGroup.right);

    assert.deepEqual(magentaMarks, [
      {
        top: `${firstGroup.bottom}px`,
        left: `${(overlapLeft + overlapRight) / 2}px`,
        height: "32px",
      },
    ]);
  });

  await t.test("accepts the expected mobile gap with no horizontal neighbors", async () => {
    await page.setViewportSize({ width: 390, height: 900 });
    const { reports, diagnostics } = await page.evaluate((opts) => window.__gridlinesAudit(opts), {
      draw: false, spacing: rules(10),
    });
    // Stacked cards have no horizontal neighbors, so the column rule reports both groups.
    assert.deepEqual(diagnostics.map(({ selector, reason }) => [selector, reason]), [
      ["First group", "no measurable column pairs in"], ["Second group", "no measurable column pairs in"],
    ]);
    const gaps = reports.flatMap((r) => r.spacing?.gaps || []);

    assert.equal(gaps.length, 5);
    assert.ok(gaps.every((g) => g.axis === "row" && g.px === 10 && !g.miss));
    assert.equal(await page.locator("[data-gridline]").count(), 0);
  });

  await t.test("checks columns independently of rows", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const reports = await measure(page, {
      draw: false,
      spacing: [{ selector: ".cards", column: 18 }],
    });
    const first = gapsFrom(reports, "First group");
    assert.deepEqual(
      first.map((g) => [g.axis, g.px, g.expected, g.miss]),
      [
        ["column", 20, 18, true],
        ["column", 20, 18, true],
      ],
    );
  });

  await t.test("measures both neighbors under a spanning card", async () => {
    await page.setContent(`
      <div aria-label="Spanning" style="display:grid; grid-template-columns:1fr 1fr; gap:12px">
        <div style="grid-column:span 2; height:40px">Top</div>
        <div style="height:40px" aria-label="Left">Left</div>
        <div style="height:40px; margin-top:8px" aria-label="Right">Right</div>
        <div style="position:absolute; height:40px">Overlay</div>
      </div>`);
    await page.addScriptTag({ content: probeSource() });
    const reports = await measure(page, {
      draw: false,
      spacing: [{ selector: '[aria-label="Spanning"]', row: 12 }],
    });
    assert.deepEqual(
      gapsFrom(reports, "Spanning").map(({ to, px, miss }) => [to, px, miss]),
      [
        ["Left [2]", 12, false],
        ["Right [3]", 20, true],
      ],
    );
  });

  await t.test("finds the next occupied row independently in each column of a spanning card", async () => {
    await page.setContent(`
      <main aria-label="Staggered" style="display:grid;grid-template-columns:100px 100px;grid-auto-rows:40px;gap:10px">
        <div id="top" style="grid-column:span 2"></div>
        <div id="left"></div>
        <div id="right" style="grid-row:3;grid-column:2"></div>
      </main>`);
    await page.addScriptTag({ content: probeSource() });
    const reports = await measure(page, { draw: false, spacing: [{ selector: "main", row: 10 }] });
    assert.deepEqual(gapsFrom(reports, "Staggered").map(({ to, px, miss }) => [to, px, miss]), [
      ["#left [2]", 10, false], ["#right [3]", 60, true],
    ]);
  });

  await t.test("skips items beyond a shorter neighbour", async () => {
    await page.setContent(`
      <div aria-label="Toolbar" style="display:flex;align-items:center;gap:20px">
        <div style="width:100px;height:100px">A</div>
        <div style="width:100px;height:40px">B</div>
        <div style="width:100px;height:100px">C</div>
      </div>`);
    await page.addScriptTag({ content: probeSource() });
    const reports = await measure(page, {
      draw: false,
      spacing: [{ selector: '[aria-label="Toolbar"]', column: 20 }],
    });
    assert.deepEqual(
      gapsFrom(reports, "Toolbar").map(({ from, to, px, miss }) => [from, to, px, miss]),
      [
        ["div [1]", "div [2]", 20, false],
        ["div [2]", "div [3]", 20, false],
      ],
    );
  });

  await t.test("reports a negative gap once when cards share the same leading edge", async () => {
    await page.setContent(`
      <main aria-label="Overlapping cards" style="display:flex;flex-direction:column;gap:20px;width:240px">
        <article aria-label="First" style="height:50px;margin-bottom:-70px">A</article>
        <article aria-label="Second" style="height:30px">B</article>
      </main>
    `);
    await page.addScriptTag({ content: probeSource() });
    const reports = await measure(page, { draw: false, spacing: [{ selector: "main", row: 20 }] });

    assert.deepEqual(gapsFrom(reports, "Overlapping cards"), [
      { axis: "row", physicalAxis: "y", px: -30, expected: 20, from: "First [1]", to: "Second [2]", miss: true },
    ]);
  });
});
