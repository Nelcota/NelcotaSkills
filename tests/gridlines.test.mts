import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmdirSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import type { Page } from "playwright";
import { compareManifests, gridlineDeviations } from "../nelcota-gridlines/scripts/comparison.mts";
import type { ViewportReport } from "../nelcota-gridlines/scripts/comparison.mts";
import { probeSource } from "../nelcota-gridlines/scripts/probe.mts";
import type { GridlinesOptions, GridlinesReport } from "../nelcota-gridlines/scripts/probe.mts";

const measure = (page: Page, options?: GridlinesOptions) =>
  page.evaluate((opts) => window.__gridlines(opts), options);
const load = async (page: Page, html: string) => {
  await page.setContent(html);
  await page.addScriptTag({ content: probeSource() });
};

test("both Gridlines entry points measure spacing and alignment in independent documents", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());
  for (const entry of ["console", "audit"] as const) {
    const page = await browser.newPage();
    await page.setContent('<main style="display:grid;gap:12px"><p style="margin:0">A</p><p style="margin:0">B</p></main>');
    await page.addScriptTag({ content: probeSource(entry) });
    const measured = await page.evaluate((entry) => {
      const options = {
        containers: "main", spacing: [{ selector: "main", row: 12 }],
        alignment: [{ selector: "p", reference: "main", edge: "left" }],
      };
      const reports = entry === "console" ? window.__gridlines(options) : window.__gridlinesAudit(options).reports;
      return {
        gaps: reports.flatMap((report) => report.spacing?.gaps.map((gap) => gap.px) ?? []),
        sources: window.__gridlinesAudit(options).coverage.map(({ source }) => source),
      };
    }, entry);
    assert.deepEqual(measured.gaps, [12]);
    assert.ok(measured.sources.includes("ALIGNMENT") && measured.sources.includes("SPACING"));
    await assert.rejects(page.evaluate(() => window.__gridlinesAudit({
      spacing: [{ selector: "main", row: 12, colum: 10 }],
    })), /Unknown key "colum"/);
    await page.close();
  }
});

test("alignment in Chromium", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());

  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });

  await t.test("draws on the HTML root when the body is missing", async () => {
    await load(page, "<main><p>First row</p><p>Second row</p></main>");

    await page.evaluate(() => {
      const main = document.querySelector("main");
      if (!main) throw new Error("Missing test container");

      document.documentElement.append(main);
      document.body.remove();
    });

    assert.equal(await page.evaluate(() => document.body), null);
    const [report] = await measure(page, { containers: "main" });

    assert.equal(report?.rows.length, 2);
    assert.ok(await page.locator("html > [data-gridline-layer] > [data-gridline]").count());
  });

  await t.test("redrawing and clearing guides preserves the page's own gridline attributes", async () => {
    await load(page, '<nav data-gridline-layer><p data-gridline>Home</p><p>Settings</p></nav>');
    for (const draw of [true, true, false]) {
      const [report] = await measure(page, { containers: "nav", draw });
      assert.deepEqual(report?.rows.map(({ lt }) => lt), ["Home", "Settings"]);
      assert.equal(await page.locator("nav[data-gridline-layer] > [data-gridline]").count(), 1);
      assert.equal(await page.locator("[data-nelcota-gridlines]").count(), draw ? 1 : 0);
    }
  });

  await t.test("rejects null and misspelled options at the browser boundary", async () => {
    await load(page, "<nav><p>First row</p><p>Second row</p></nav>");
    const cases = [
      [null, /Gridlines options must be an object/],
      [{ draw: null }, /Gridlines draw option must be a boolean/],
      [{ containers: null }, /Gridlines containers option must be a selector string/],
      [{ spcing: [] }, /Unknown key "spcing" in Gridlines options/],
      [{ spacing: [{ selector: "nav", row: 10, colum: 12 }] }, /Unknown key "colum" in spacing rule/],
      [{ alignment: [{ selector: "p", reference: "nav", edge: "left", offset: 5 }] }, /Unknown key "offset" in alignment rule/],
    ] as const;

    for (const [options, message] of cases) {
      await assert.rejects(
        page.evaluate((input) => {
          Reflect.apply(window.__gridlines, window, [input]);
        }, options),
        message,
      );
    }
  });

  await t.test(
    "discovers native dialogs and paints the guides over a transformed modal",
    async () => {
      await load(
        page,
        `
      <dialog aria-label="Settings" style="width:100px; padding:12px; border:2px solid; transform:translateX(30px)">
        <p>One</p>
        <p>Two</p>
      </dialog>
    `,
      );
      assert.deepEqual(await measure(page, { draw: false }), []);
      const dialog = page.locator("dialog");
      await dialog.evaluate((el) => {
        if (!(el instanceof HTMLDialogElement)) throw new Error("Expected a dialog");
        el.showModal();
      });

      const before = await dialog.screenshot();
      const [report] = await measure(page);
      assert.ok(report);
      assert.equal(report.container, "Settings");
      assert.equal(report.lines.lead, 14);
      assert.notDeepEqual(
        await dialog.screenshot(),
        before,
        "guide should change pixels inside the modal",
      );

      const guides = page.locator("[data-gridline]");
      const guideCount = await guides.count();
      assert.ok(guideCount > 0);
      assert.equal(
        await guides.first().evaluate((el) => el.getBoundingClientRect().left),
        report.x + report.lines.lead,
      );
      await measure(page);
      assert.equal(await guides.count(), guideCount);
      assert.deepEqual(await measure(page, { draw: false }), [report]);
      assert.deepEqual(
        await dialog.screenshot(),
        before,
        "draw: false should remove previous guides",
      );
    },
  );

  await t.test("measures compact explicit containers and skips hidden matches", async () => {
    await load(
      page,
      `
      <nav aria-label="Compact" style="width:100px;height:20px">Menu</nav>
      <nav aria-label="Hidden" style="display:none">Hidden</nav>
    `,
    );
    assert.deepEqual(await measure(page, { draw: false }), []);
    const reports = await measure(page, { draw: false, containers: "nav" });

    assert.deepEqual(
      reports.map(({ container, w }) => [container, w]),
      [["Compact", 100]],
    );
  });

  await t.test("treats fully transparent fills, borders and shadows of any color as no box", async () => {
    const invisible = [
      "background-color: rgba(255, 255, 255, 0)",
      "background-color: oklch(0.9 0.1 200 / 0)",
      "border: 1px solid hsl(0 0% 100% / 0); padding-left: 19px",
      "box-shadow: 0 0 #0000, 0 0 0 0 #fff",
    ];
    for (const style of invisible) {
      await load(page, `<style>nav { width: 300px } a { display: block; width: 200px; padding: 8px 12px }</style>
        <nav><a>Home</a><a>Projects</a><a style="padding-left: 20px; ${style}">Settings</a><a>Profile</a></nav>`);
      const [report] = await measure(page, { containers: "nav", draw: false });
      assert.deepEqual(report?.rows.map(({ leftKind, left }) => [leftKind, left]),
        [["text", 12], ["text", 12], ["text", 20], ["text", 12]], style);
      assert.deepEqual(report?.outliers.map(({ px, line }) => [px, line]), [[20, 12]], style);
    }
  });

  await t.test("skips text that is rendered hidden, whatever its class name", async () => {
    const box = "position: absolute; width: 1px; height: 1px; overflow: hidden; white-space: nowrap";
    const hidden = [
      `<style>.visually-hidden { ${box}; padding: 0; margin: -1px; clip: rect(0, 0, 0, 0); border: 0 }</style>
        <span class="visually-hidden">Bootstrap hidden</span>`,
      `<span style="${box}; margin-left: 30px; clip: rect(0 0 0 0)">Clip rect</span>`,
      `<span style="${box}; margin-left: 30px; clip-path: inset(50%)">Clip path</span>`,
      `<span style="position: absolute; margin-left: 30px; clip: rect(0 0 0 0)">Clip without overflow</span>`,
      `<div style="height: 0; overflow: hidden"><span style="padding-left: 30px">Collapsed</span></div>`,
      `<div style="height: 0; overflow: hidden"><svg style="margin-left: 30px" width="20" height="20"><rect width="20" height="20"/></svg></div>`,
    ];
    for (const markup of hidden) {
      await load(page, `<style>nav { width: 300px } a { display: block; width: 200px; padding: 8px 12px }</style>
        <nav><a>Home</a><a>Projects</a>${markup}<a>Settings</a><a>Profile</a></nav>`);
      const [report] = await measure(page, { containers: "nav", draw: false });
      assert.deepEqual(report?.rows.map(({ leftKind, left }) => [leftKind, left]),
        [["text", 12], ["text", 12], ["text", 12], ["text", 12]], markup);
      assert.deepEqual(report?.outliers, [], markup);
    }
  });

  await t.test("measures against a 1 px divider that no clip reduces", async () => {
    await load(page, `<div id="divider" style="position: absolute; left: 40px; top: 10px; width: 1px; height: 80px;
      background: #000"></div><p id="label" style="position: absolute; left: 40px; top: 20px; margin: 0">Label</p>`);
    const result = await page.evaluate(() => window.__gridlinesAudit({
      draw: false, alignment: [{ selector: "#label", reference: "#divider", edge: "left" }],
    }));
    assert.ok(result.reports.some(({ measurements }) =>
      measurements.some(({ location, miss }) => location.includes("#label / left against #divider") && !miss)),
      JSON.stringify(result.diagnostics ?? result));
  });

  await t.test("keeps content below the first viewport when the root or body overflow goes to the viewport", async () => {
    const content = `<div style="height:1200px"></div><nav id="below" style="width:300px">
      <a style="display:block;padding:8px 12px">Home</a><a style="display:block;padding:8px 12px">Projects</a></nav>`;
    const cases = [
      ["body overflow-x", "<style>html, body { height: 100%; margin: 0 } body { overflow-x: hidden }</style>"],
      ["html overflow-x", "<style>html { height: 100%; overflow-x: hidden } body { margin: 0 }</style>"],
    ];
    for (const [name, style] of cases) {
      for (const scroll of [0, 1100]) {
        await load(page, style + content);
        await page.evaluate((y) => window.scrollTo(0, y), scroll);
        const result = await page.evaluate(() => window.__gridlinesAudit({ containers: "#below", draw: false }));
        assert.deepEqual(result.diagnostics, [], `${name}, scrolled ${scroll}`);
        assert.equal(result.reports[0]?.rows.length, 2, `${name}, scrolled ${scroll}`);
      }
    }

    // When the root has its own overflow, the body's overflow is not propagated and clips its content.
    await load(page, `<style>html { height: 100%; overflow: auto } body { height: 100%; margin: 0;
      overflow: hidden }</style>${content}`);
    const clipped = await page.evaluate(() => window.__gridlinesAudit({ containers: "#below", draw: false }));
    assert.deepEqual(clipped.reports, []);
  });

  await t.test("extends an overflow clip by its overflow-clip-margin", async () => {
    await load(page, `<div style="overflow:clip;overflow-clip-margin:40px;height:10px;width:400px">
      <nav id="margin" style="padding-top:12px;width:300px"><a style="display:block;padding:8px 12px">Home</a>
      <a style="display:block;padding:8px 12px">Projects</a></nav></div>`);
    const result = await page.evaluate(() => window.__gridlinesAudit({ containers: "#margin", draw: false }));
    assert.deepEqual(result.diagnostics, []);
    assert.equal(result.reports.length, 1);
  });

  await t.test("measures a popover that escapes a transformed card with hidden overflow", async () => {
    await load(page, `<div style="transform:translateX(0);overflow:hidden;width:50px;height:20px">
      <div id="menu" popover style="margin:0;inset:auto;left:100px;top:100px;width:300px">
      <nav id="inside" style="width:300px"><a style="display:block;padding:8px 12px">Home</a>
      <a style="display:block;padding:8px 12px">Projects</a></nav></div></div>`);
    await page.evaluate(() => document.getElementById("menu")?.showPopover());
    const result = await page.evaluate(() => window.__gridlinesAudit({ containers: "#inside", draw: false }));
    assert.deepEqual(result.diagnostics, []);
    assert.equal(result.reports[0]?.rows.length, 2);
  });

  await t.test("still clips a fixed box inside an ancestor that will change its transform", async () => {
    await load(page, `<div style="will-change:transform;overflow:hidden;width:50px;height:20px">
      <nav id="fixed" style="position:fixed;left:100px;top:100px;width:300px">
      <a style="display:block;padding:8px 12px">Home</a><a style="display:block;padding:8px 12px">Projects</a></nav></div>`);
    const result = await page.evaluate(() => window.__gridlinesAudit({ containers: "#fixed", draw: false }));
    assert.deepEqual(result.reports, []);
  });

  await t.test("reports items scrolled out of a horizontal scroller as clipped, not partial coverage", async () => {
    const items = [1, 2, 3, 4, 5, 6].map((index) => `<div style="flex:0 0 150px"><nav id="item${index}">
      <a style="display:block;padding:8px 12px">Home</a><a style="display:block;padding:8px 12px">Projects</a></nav></div>`);
    await load(page, `<div style="display:flex;overflow-x:auto;width:400px;gap:10px">${items.join("")}</div>`);
    const result = await page.evaluate(() => window.__gridlinesAudit({ containers: "nav", draw: false }));
    assert.deepEqual(result.diagnostics, []);
    const [coverage] = result.coverage;
    assert.equal(coverage?.measured, 3);
    assert.deepEqual(coverage?.skipped, ["#item4", "#item5", "#item6"].map((target) => ({ target, reason: "clipped" })));

    const spacing = await page.evaluate(() => window.__gridlinesAudit({ draw: false, spacing: [{ selector: "nav", row: 0 }] }));
    assert.deepEqual(spacing.diagnostics, []);
    assert.deepEqual(spacing.coverage.find(({ source }) => source === "SPACING")?.skipped.map(({ reason }) => reason),
      ["clipped", "clipped", "clipped"]);

    const references = await page.evaluate(() => window.__gridlinesAudit({ draw: false,
      alignment: [{ selector: "nav:not(#item1)", reference: "#item1", edge: "top" }] }));
    assert.deepEqual(references.diagnostics, []);
    assert.deepEqual(references.coverage[0]?.skipped.map(({ reason }) => reason),
      ["clipped", "clipped", "clipped"]);
  });

  await t.test("limits spacing to requested pairs and follows a bordered carousel when scrolled", async () => {
    await load(page, `
      <nav><p>Home</p><p style="padding-left:20px">Indented</p></nav>
      <section id="rail" style="display:flex;gap:10px;width:210px;overflow:auto;border:24px solid">
        <div id="a" style="flex:none;width:100px">A</div>
        <div id="b" style="flex:none;width:100px">B</div>
        <div id="c" style="flex:none;width:100px;margin-left:6px;transform:translateY(5px)">C</div>
      </section>`);
    const spacing = [{ selector: "#rail", column: 10 }];
    const audit = await page.evaluate((spacing) => window.__gridlinesAudit({ spacing }), spacing);
    assert.deepEqual(audit.diagnostics, []);
    assert.deepEqual(audit.coverage.map(({ source }) => source), ["SPACING"]);
    assert.deepEqual(audit.reports.flatMap((r) => r.measurements.map((m) => [m.measuredPx, m.miss])), [[10, false]]);
    const combined = await measure(page, { containers: "nav, #rail", spacing, draw: false });
    assert.equal(combined[0]?.outliers.length, 1);
    assert.equal(combined[1]?.rows[0]?.centreSpread, 0);
    await page.locator("#rail").evaluate((rail) => { rail.scrollLeft = rail.scrollWidth; });
    const [scrolled] = await measure(page, { spacing });
    assert.deepEqual(scrolled?.spacing?.gaps.map(({ from, to, px, miss }) => [from, to, px, miss]),
      [["#b [2]", "#c [3]", 16, true]]);
    const ticks = await page.locator("[data-gridline]").evaluateAll((marks) =>
      marks.filter((mark) => getComputedStyle(mark).borderLeftStyle === "solid")
        .map((mark) => mark.getBoundingClientRect().x));
    const check = scrolled?.measurements[0];
    assert.deepEqual(ticks, [check?.referencePoint?.x, check?.point.x]);
  });

  await t.test("content-visibility hides descendants while preserving the parent's border box", async () => {
    await load(page, `
      <main style="display:grid;gap:12px">
        <section id="collapsed" style="content-visibility:hidden;height:120px">Hidden text
          <nav><p>Home</p><p style="margin-left:25px">Other</p></nav>
        </section>
        <section id="shown">Visible</section>
      </main>`);
    const audit = await page.evaluate(() => window.__gridlinesAudit({
      containers: "#collapsed, nav", spacing: [{ selector: "main", row: 12 }],
      alignment: [{ selector: "nav", reference: "#shown", edge: "left" }], draw: false,
    }));
    assert.deepEqual(audit.reports.flatMap((r) => r.rows), []);
    assert.deepEqual(audit.reports.flatMap((r) => r.measurements.map((m) => m.measuredPx)), [12]);
    assert.deepEqual(audit.coverage.find((entry) => entry.source === "ALIGNMENT")?.skipped,
      [{ target: "nav", reason: "hidden-or-boxless" }]);
  });

  await t.test("scrolling to a different pair with identical labels cannot confirm a correction", async () => {
    await load(page, `
      <style>#rail {display:flex;width:210px;gap:10px;overflow:hidden} #rail div {flex:none;width:100px}</style>
      <main id="rail"><div>A</div><div class="target" style="margin-left:10px">B</div>
        <div>A</div><div class="target">B</div></main>
      <div id="anchor" style="margin-left:110px">Anchor</div>`);
    async function capture(scroll: number): Promise<ViewportReport> {
      const { reports, diagnostics } = await page.evaluate((scroll) => {
        const rail = document.querySelector("#rail")!;
        rail.scrollLeft = scroll;
        if (rail.scrollLeft !== scroll) throw new Error("Requested carousel position is unreachable");
        return window.__gridlinesAudit({ draw: false, spacing: [{ selector: "#rail", column: 10 }],
          alignment: [{ selector: ".target", reference: "#anchor", edge: "left" }] });
      }, scroll);
      assert.deepEqual(diagnostics, []);
      const measurements = reports.flatMap((report) => report.measurements);
      return { name: "desktop", width: 800, height: 600, report: "", screenshot: "", measured: measurements.length,
        diagnostics: [], deviations: gridlineDeviations(measurements, new Map()), measurements };
    }
    const before = await capture(0);
    const after = await capture(230);
    assert.deepEqual([before.deviations.length, after.deviations.length], [2, 0]);
    const [comparison] = compareManifests([before], [after]).comparisons;
    assert.deepEqual(comparison?.resolved, []);
    assert.deepEqual(comparison?.unverified.map(({ reason }) => reason), ["ambiguous", "ambiguous"]);
  });

  await t.test("resolves calc() in clip-path insets", async () => {
    await load(page, `<style>nav { width: 300px } a { display: block; width: 200px; padding: 8px 12px }</style>
      <nav><a>Home</a><a>Projects</a><span style="position:absolute;margin-left:30px;white-space:nowrap;
      clip-path:inset(calc(50% - 0.25px))">Calc clip</span><a>Settings</a></nav>`);
    const [report] = await measure(page, { containers: "nav", draw: false });
    assert.deepEqual(report?.rows.map(({ left }) => left), [12, 12, 12]);
  });

  await t.test("reports an 8 px vertical deviation within a single flex line", async () => {
    const icon = '<svg width="20" height="20"><rect width="20" height="20"/></svg>';
    await load(
      page,
      `
      <header style="display:flex;align-items:center;gap:10px;height:40px">
        ${icon}
        <div id="moved" style="height:20px;transform:translateY(8px)">${icon}</div>
        <span style="font-size:12px">Two<br>lines</span>
      </header>
    `,
    );
    const [report] = await measure(page, { draw: false });
    assert.ok(report);
    assert.equal(report.rows.length, 1);
    assert.deepEqual(
      report.outliers.filter(({ edge }) => edge === "vertical-centre").map(({ px }) => px),
      [8],
    );

    await page.locator("#moved").evaluate((el) => {
      if (!(el instanceof HTMLElement)) throw new Error("Expected an HTML element");
      el.style.transform = "none";
    });
    const [aligned] = await measure(page, { draw: false });
    assert.equal(aligned?.rows[0]?.centreSpread, 0);
    assert.ok(aligned);
    assert.ok(aligned.outliers.every(({ edge }) => edge !== "vertical-centre"));
  });

  await t.test("keeps wrapped flex lines separate", async () => {
    const icon = '<svg width="48" height="20"><rect width="48" height="20"/></svg>';
    await load(
      page,
      `<header style="display:flex;flex-wrap:wrap;width:60px">${icon}${icon}</header>`,
    );
    const [report] = await measure(page, { draw: false, containers: "header" });
    assert.ok(report);
    assert.equal(report.rows.length, 2);
    assert.ok(report.outliers.every(({ edge }) => edge !== "vertical-centre"));
  });

  await t.test("discovers shadow containers and measures slotted grid items through display contents", async () => {
    await load(page, `
      <x-gallery>
        <template shadowrootmode="open">
          <style>
            section { display:grid; width:200px; gap:10px; }
            .boxless { display:contents; }
          </style>
          <section id="inner" aria-label="Gallery">
            <div class="boxless"><slot></slot></div>
            <article id="last-card" style="height:30px">Third</article>
          </section>
        </template>
        <article id="first-card" style="height:30px">First</article>
        <article id="second-card" style="height:30px">Second</article>
      </x-gallery>
    `);
    assert.ok((await measure(page, { draw: false })).some(({ container }) => container === "Gallery"));
    const result = await page.evaluate(() => window.__gridlinesAudit({
      containers: "#inner", draw: false,
      spacing: [{ selector: "#inner", row: 10 }],
      alignment: [{ selector: "#last-card", reference: "#first-card", edge: "left" }],
    }));
    const gallery = result.reports.find(({ container }) => container === "Gallery");
    assert.equal(gallery?.rows.length, 3);
    assert.deepEqual(gallery.spacing?.gaps.map(({ px, from, to }) => [px, from, to]), [
      [10, "#first-card [1]", "#second-card [2]"], [10, "#second-card [2]", "#last-card [3]"],
    ]);
    assert.ok(result.reports.some(({ measurements }) =>
      measurements.some(({ location, miss }) => location.includes("#last-card / left against #first-card") && !miss)));
    assert.deepEqual(result.diagnostics, []);
  });

  await t.test("reports the vertical offset within a wrapped flex line", async () => {
    await load(page, `
      <style>
        #toolbar { display:flex; flex-wrap:wrap; width:145px; gap:10px; align-items:center }
        button { width:60px; height:32px }
        #second { transform:translateY(8px) }
      </style>

      <section id="toolbar">
        <button id="first">First</button>
        <button id="second">Second</button>
        <button id="third">Third</button>
      </section>
    `);
    const [report] = await measure(page, { containers: "#toolbar", draw: false });
    assert.equal(report?.rows.length, 2);
    assert.deepEqual(report.outliers.map(({ edge, px }) => [edge, px]), [["vertical-centre", 8]]);
  });

  await t.test("accounts for item margins when identifying wrapped flex rows", async () => {
    await load(page, `
      <style>
        #toolbar { display:flex; flex-wrap:wrap; width:200px; gap:10px }
        button { box-sizing:border-box; height:32px }
        #first { width:70px }
        #second { width:60px; margin-inline-start:140px }
      </style>

      <section id="toolbar">
        <button id="first">First</button>
        <button id="second">Second</button>
      </section>
    `);
    const options = { containers: "#toolbar", draw: false };
    const [wrapped] = await measure(page, options);
    assert.equal(wrapped?.rows.length, 2);
    assert.ok(wrapped.outliers.every(({ edge }) => edge !== "vertical-centre"));

    await page.locator("#second").evaluate((element) => {
      if (!(element instanceof HTMLElement)) throw new Error("Expected a button");
      element.style.marginInlineStart = "-55px";
    });
    const [overlapping] = await measure(page, options);
    assert.equal(overlapping?.rows.length, 1);
    assert.equal(overlapping.rows[0]?.centreSpread, 0);
  });

  await t.test("applies the tolerance before rounding inferred alignment", async () => {
    await load(page, `
      <style>section{width:240px}p{margin:0;height:24px;padding-left:10.5px}#target{padding-left:11.7px}</style>

      <section id="container">
        <p id="a">Alpha</p>
        <p id="b">Beta</p>
        <p id="target">Target</p>
      </section>
    `);
    const [report] = await measure(page, { containers: "#container", draw: false });
    const target = report?.measurements.find(({ location }) => location.includes("Target / leading"));
    assert.equal(target?.expectedPx, 10.5);
    assert.ok(target.measuredPx - target.expectedPx > 1);
    assert.equal(target.miss, true);
  });

  await t.test("keeps transformed SVG ink in the measurement", async () => {
    await load(page, `
      <style>
        #icons{width:250px;padding:10px}.iconrow{height:40px}svg{display:block}#rotated{transform:rotate(90deg)}
      </style>
      <section id="icons">
        <div class="iconrow"><svg id="straight" width="24" height="24" viewBox="0 0 24 24">
          <rect x="2" y="4" width="10" height="6"/></svg></div>
        <div class="iconrow"><svg id="rotated" width="24" height="24" viewBox="0 0 24 24">
          <rect x="2" y="4" width="10" height="6"/></svg></div>
      </section>`);
    const inkOffset = await page.locator("#icons").evaluate((container) =>
      (container.querySelector("#rotated rect")?.getBoundingClientRect().left ?? 0) -
        container.getBoundingClientRect().left);
    const [report] = await measure(page, { containers: "#icons", draw: false });
    assert.equal(report?.rows.length, 2);
    assert.equal(report.measurements.find(({ key }) => key.includes("rotated"))?.measuredPx, inkOffset);
  });

  await t.test("measures logical row and column gaps in a vertical writing mode", async () => {
    await load(page, `
      <style>
        #grid { display:grid; writing-mode:vertical-rl; grid-template:30px 30px / 30px 30px;
          gap:6px 12px; width:max-content }
      </style>
      <section id="grid"><i id="a">A</i><i id="b">B</i><i id="c">C</i><i id="d">D</i></section>
    `);
    const [report] = await measure(page, { containers: "#grid", spacing: [{ selector: "#grid", row: 6, column: 12 }],
      draw: false });
    assert.deepEqual(report?.spacing?.gaps.map(({ axis, physicalAxis, px, miss }) => [axis, physicalAxis, px, miss]),
      [["row", "x", 6, false], ["row", "x", 6, false], ["column", "y", 12, false], ["column", "y", 12, false]]);
  });

  await t.test("verifies inferred guide identity independently of its coordinate", async () => {
    async function capture(anchorIds: [string, string], padding: number): Promise<ViewportReport> {
      await load(page, `
        <style>section{width:200px}p{height:24px;margin:0;padding-left:10px}#target{padding-left:${padding}px}</style>
        <section id="container"><p id="${anchorIds[0]}">Alpha</p><p id="${anchorIds[1]}">Beta</p>
        <p id="target">Target</p></section>`);
      const reports = await measure(page, { containers: "#container", draw: false });
      const measurements = reports.flatMap((report) => report.measurements);
      return { name: "desktop", width: 800, height: 600, report: "", screenshot: "", measured: measurements.length,
        diagnostics: [], deviations: gridlineDeviations(measurements, new Map()), measurements };
    }
    const baseline = await capture(["a", "b"], 16);
    const fixed = await capture(["a", "b"], 10);
    const replaced = await capture(["c", "d"], 10);
    const legacy = { ...baseline,
      measurements: baseline.measurements?.map(({ referenceKeys: _keys, ...measurement }) => measurement) ?? [] };
    assert.equal(compareManifests([baseline], [fixed]).comparisons[0]?.resolved.length, 1);
    assert.deepEqual(compareManifests([baseline], [replaced]).comparisons[0]?.unverified.map(({ reason }) => reason),
      ["reference-changed"]);
    assert.deepEqual(compareManifests([legacy], [fixed]).comparisons[0]?.unverified.map(({ reason }) => reason),
      ["reference-unrecorded"]);
  });

  await t.test("measures a chosen border edge and reports unusable references", async () => {
    await load(page, `
      <div id="toolbar" style="position:absolute;left:40px;top:8px">Toolbar</div>
      <div id="panel" class="duplicate" style="position:absolute;left:28px;top:100px">Results</div>
      <div class="duplicate" style="display:none">Other panel</div>
      <div style="opacity:0"><div id="transparent-target">Transparent target</div></div>
    `);
    const result = await page.evaluate((source) => {
      window.eval(source);
      return window.__gridlinesAudit({ alignment: [
        { selector: "#toolbar", reference: "#panel", edge: "left" },
        { selector: "#toolbar", reference: "#panel", edge: "top" },
        { selector: "#toolbar", reference: ".duplicate", edge: "left" },
        { selector: "#toolbar", reference: "#missing", edge: "left" },
        { selector: "#toolbar", reference: ".duplicate:last-child", edge: "left" },
        { selector: "#missing", reference: "#panel", edge: "left" },
        { selector: "#transparent-target", reference: "#panel", edge: "left" },
        { selector: "#toolbar", reference: "#transparent-target", edge: "left" },
      ] });
    }, probeSource("audit"));
    assert.equal(result.reports.length, 1);
    assert.deepEqual(result.reports[0]?.measurements.map(({ measuredPx, expectedPx, miss }) =>
      [measuredPx, expectedPx, miss]), [[40, 28, true], [8, 100, true]]);
    assert.match(result.diagnostics[0]?.reason ?? "", /exactly one element, and that element must be visible/);
    assert.deepEqual(result.diagnostics.map(({ source, selector }) => [source, selector]), [
      ["ALIGNMENT", ".duplicate"], ["ALIGNMENT", "#missing"], ["ALIGNMENT", ".duplicate:last-child"],
      ["ALIGNMENT", "#missing"],
      ["ALIGNMENT", "#transparent-target"], ["ALIGNMENT", "#transparent-target"],
    ]);
    assert.equal(await page.locator('[data-gridline][style*="dashed"]').count(), 2);
  });

  await t.test("confirms a gap fix only after the same pair is measured with the same target", async () => {
    async function capture(gap: number, target: number, labels: string[]): Promise<ViewportReport> {
      const cards = labels.map((label) => `<article>${label}</article>`).join("");
      await load(page, `<main id="cards" style="display:grid;gap:${gap}px">${cards}</main>`);
      const reports = await measure(page, {
        draw: false, containers: "#cards", spacing: [{ selector: "#cards", row: target }],
      });
      const measurements = reports.flatMap((report) => report.measurements);
      return {
        name: "desktop", width: 800, height: 600, report: "", screenshot: "",
        measured: measurements.length, diagnostics: [],
        deviations: gridlineDeviations(measurements, new Map()), measurements,
      };
    }

    const before = await capture(32, 20, ["One", "Two"]);
    const fixed = await capture(20, 20, ["One", "Two"]);
    const removed = await capture(32, 20, ["One"]);
    const changed = await capture(32, 32, ["One", "Two"]);
    const repeated = await capture(32, 20, ["One", "One"]);
    const repeatedFixed = await capture(20, 20, ["One", "One"]);
    const { measurements: _, ...legacy } = before;
    assert.ok(before.measurements);
    const alternateGuide: ViewportReport = {
      ...before,
      deviations: [],
      measurements: before.measurements.map((check) => ({ ...check, miss: false })),
    };

    const [confirmed] = compareManifests([before], [fixed]).comparisons;
    assert.deepEqual(confirmed?.resolved.map(({ after }) => [after.measuredPx, after.expectedPx]), [[20, 20]]);
    for (const [baseline, current, reason] of [
      [before, removed, "not-remeasured"],
      [removed, before, "no-baseline"],
      [before, changed, "reference-changed"],
      [fixed, changed, "reference-changed"],
      [repeated, repeatedFixed, "ambiguous"],
      [legacy, fixed, "legacy-manifest"],
      [before, alternateGuide, "alternate-guide"],
      [alternateGuide, before, "alternate-guide"],
    ] as const) {
      const [result] = compareManifests([baseline], [current]).comparisons;
      assert.deepEqual(result?.resolved, []);
      assert.deepEqual(result?.added, []);
      assert.deepEqual(result?.unverified.map((issue) => issue.reason), [reason]);
    }
  });

  await t.test("measures RTL rows from the inline start and draws mirrored guides", async () => {
    const icon = '<svg width="16" height="16"><rect width="16" height="16"/></svg>';
    const row = (label: string, inset = 12) =>
      `<div style="display:flex;align-items:center;gap:8px;height:32px;padding:0 ${inset}px">${icon}<span>${label}</span></div>`;
    const capture = async (direction: "ltr" | "rtl") => {
      await load(page, `<nav dir="${direction}" id="menu" style="width:300px">
        ${row("Home")}${row("Settings and preferences")}${row("Help", 15)}<p style="margin:0 12px">Ragged words</p></nav>`);
      const [report] = await measure(page, { containers: "#menu" });
      assert.ok(report);
      const guides = await page.locator("[data-gridline]").evaluateAll((marks) =>
        marks.map((mark) => mark.getBoundingClientRect().left));
      return { report, guides };
    };

    const ltr = await capture("ltr");
    const rtl = await capture("rtl");
    assert.equal(rtl.report.direction, "rtl");
    assert.deepEqual(rtl.report.lines, ltr.report.lines);
    assert.deepEqual(rtl.report.outliers, ltr.report.outliers);
    assert.deepEqual(rtl.report.outliers.map(({ edge, px }) => [edge, px]),
      [["leading", 15], ["label", 39], ["icon-column", 23]]);
    const right = rtl.report.x + rtl.report.w;
    const leading = rtl.report.measurements.find(({ location, miss }) => miss && location.endsWith("/ leading"));
    assert.deepEqual([leading?.point.x, leading?.referencePoint?.x], [right - 15, right - 12]);
    assert.deepEqual(rtl.guides, ltr.guides.map((x) => rtl.report.x + right - x));
  });

  await t.test("keeps guides on the measured edges under a transformed body", async () => {
    await load(page, `<style>body { margin:30px; transform:translateZ(0) }</style>
      <nav id="offset" style="width:300px;margin-left:50px"><p style="margin:0">One</p><p style="margin:0">Two</p></nav>`);
    const [report] = await measure(page, { containers: "#offset" });
    assert.ok(report?.lines.lead !== undefined);
    const top = await page.locator("#offset").evaluate((nav) => nav.getBoundingClientRect().top);
    const guide = await page.locator("[data-gridline]").first().evaluate((mark) => {
      const { left, top } = mark.getBoundingClientRect();
      return [left, top];
    });
    assert.deepEqual(guide, [report.x + report.lines.lead, top]);
  });

  await t.test("keeps page guides below an open popover and draws its own guides above it", async () => {
    await load(page, `<style>body{margin:0}
      #menu{position:fixed;inset:0 auto auto 0;margin:0;width:400px;height:300px;background:#fff;border:0;padding:0}</style>
      <nav id="behind" style="height:500px;padding-left:50px"><p style="margin:0">One</p><p style="margin:0">Two</p></nav>
      <div id="menu" popover><p style="margin:0 0 0 20px">First item</p><p style="margin:0 0 0 20px">Second item</p></div>`);
    const menu = page.locator("#menu");
    await menu.evaluate((element) => {
      if (element instanceof HTMLElement) element.showPopover();
    });
    const before = await menu.screenshot();

    const [report] = await measure(page, { containers: "#behind" });
    assert.ok(report?.lines.lead !== undefined);
    assert.equal(await page.locator("[data-gridline]").count() > 0, true);
    assert.equal(await page.locator('[data-gridline-layer="page"]').evaluate((layer) => layer.matches(":popover-open")),
      false);
    assert.deepEqual(await menu.screenshot(), before, "page guides should stay below the open menu");
    assert.equal(await menu.evaluate((element) => element.matches(":popover-open")), true);

    await measure(page, { containers: "#menu" });
    assert.notDeepEqual(await menu.screenshot(), before, "menu guides should paint above the menu");
  });

  await t.test("cuts overlay guides where a higher overlay covers them", async () => {
    await load(page, `<style>
      dialog{margin:0;inset:0 auto auto 0;width:300px;height:200px;padding:0 0 0 40px;border:0}
      #submenu{position:fixed;margin:0;inset:0 auto auto 0;width:120px;height:200px;background:#fff;border:0;padding:0}
      </style>
      <dialog id="settings" aria-label="Settings"><p style="margin:0">One</p><p style="margin:0">Two</p>
        <div id="submenu" popover></div></dialog>`);
    await page.evaluate(() => {
      document.querySelector("dialog")?.showModal();
      document.querySelector<HTMLElement>("#submenu")?.showPopover();
    });
    const submenu = page.locator("#submenu");
    const before = await submenu.screenshot();
    const [report] = await measure(page, { containers: "#settings" });
    assert.equal(report?.lines.lead, 40);
    assert.deepEqual(await submenu.screenshot(), before, "dialog guides should not cover the submenu above it");
  });

  await t.test("ignores the page's popover and backdrop styles on the guide layer", async () => {
    await load(page, `<style>body{margin:0;background:#fff}
      ::backdrop{background:rgba(0,0,0,.5)}
      [popover]:popover-open{transform:scale(.9);translate:10px 10px;opacity:.2;transition:opacity 2s}
      div{padding:9px;border:3px solid blue}</style>
      <nav id="styled" style="width:300px;height:300px;padding-left:50px"><p style="margin:0">One</p></nav>`);
    const corner = { x: 600, y: 450, width: 100, height: 100 };
    const before = await page.screenshot({ clip: corner });
    const [report] = await measure(page, { containers: "#styled" });
    const marks = await page.locator("[data-gridline]").evaluateAll((elements) =>
      elements.map((mark) => [mark.getBoundingClientRect().left, mark.getBoundingClientRect().top]));
    assert.deepEqual(marks, [[(report?.x ?? 0) + (report?.lines.lead ?? 0), 0]]);
    assert.equal(await page.locator("[data-gridline-layer]").evaluate((layer) => getComputedStyle(layer).opacity), "1");
    assert.deepEqual(await page.screenshot({ clip: corner }), before, "the guide layer should not dim the page");
  });

  await t.test("places page guides behind a modal under transformed html and body", async () => {
    await load(page, `<style>html{transform:translate(12px, 6px)}body{margin:0;transform:translateX(40px)}</style>
      <nav id="under" style="width:300px;padding-left:50px"><p style="margin:0">One</p><p style="margin:0">Two</p></nav>
      <dialog><p>Modal</p></dialog>`);
    await page.evaluate(() => document.querySelector("dialog")?.showModal());
    const [report] = await measure(page, { containers: "#under" });
    const top = await page.locator("#under").evaluate((nav) => nav.getBoundingClientRect().top);
    const guide = await page.locator("[data-gridline]").first().evaluate((mark) => {
      const { left, top } = mark.getBoundingClientRect();
      return [left, top];
    });
    assert.deepEqual(guide, [(report?.x ?? 0) + (report?.lines.lead ?? 0), top]);
    assert.equal(await page.locator('[data-gridline-layer="page"]').evaluate((layer) => layer.matches(":popover-open")),
      false);
  });

  await t.test("leaves the overlay's children unchanged while drawing", async () => {
    await load(page, `<style>dialog{padding:0;width:300px} dialog > :last-child{margin-bottom:0}
      dialog > p{margin:0 0 40px}</style>
      <dialog id="compact" aria-label="Compact"><p>One</p><p>Two</p></dialog>`);
    const dialog = page.locator("dialog");
    await dialog.evaluate((element) => {
      if (element instanceof HTMLDialogElement) element.showModal();
    });
    const height = await dialog.evaluate((element) => element.getBoundingClientRect().height);
    await measure(page, { containers: "#compact" });
    assert.equal(await dialog.evaluate((element) => element.getBoundingClientRect().height), height);
    assert.equal(await dialog.locator("[data-gridline], [data-gridline-layer]").count(), 0);
  });

  await t.test("reports rows that run opposite to their container", async () => {
    await load(page, `<nav id="mixed" style="width:300px">
      <p style="margin:0;padding:0 12px">Home</p><p style="margin:0;padding:0 12px">Settings</p>
      <p dir="rtl" style="margin:0;padding:0 12px">Arabic label</p></nav>`);
    const result = await page.evaluate(() => window.__gridlinesAudit({ containers: "#mixed", draw: false }));
    assert.deepEqual(result.diagnostics.map(({ source, selector }) => [source, selector]), [["CONTAINERS", "#mixed"]]);
    assert.match(result.diagnostics[0]?.reason ?? "", /^1 rows run opposite to the container direction \(y\d+ Arabic label\)/);

    await load(page, `<nav id="vertical" dir="rtl" style="writing-mode:vertical-rl;height:200px">
      <p style="margin:0">One</p><p style="margin:0">Two</p></nav>`);
    const vertical = await page.evaluate(() => window.__gridlinesAudit({ containers: "#vertical", draw: false }));
    assert.deepEqual(vertical.diagnostics, []);
    assert.equal(vertical.reports[0]?.direction, "ltr");
  });
});

test("headless audit warns about unmatched spacing rules and still measures valid rules", (t) => {
  const output = mkdtempSync(join(tmpdir(), "gridlines-test-"));
  t.after(() => {
    for (const file of readdirSync(output)) unlinkSync(join(output, file));
    rmdirSync(output);
  });
  const audit = fileURLToPath(new URL("../nelcota-gridlines/scripts/audit.mts", import.meta.url));
  const gallery = new URL("../nelcota-gridlines/examples/card-gallery.html", import.meta.url);
  const result = spawnSync(process.execPath, [audit, gallery.href, output, "1440"], {
    encoding: "utf8",
    timeout: 30_000,
    env: {
      ...process.env,
      SCHEME: "light",
      SETTLE_MS: "0",
      TAG: "",
      SPACING: JSON.stringify([
        { selector: ".crads", row: 20 },
        { selector: ".gallery", row: 20 },
      ]),
    },
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /SPACING selector matched no containers: \.crads/);
  const report: GridlinesReport[] = JSON.parse(
    readFileSync(join(output, "card-gallery-html-1440.json"), "utf8"),
  );
  assert.equal(
    report.find(({ container }) => container === "Card gallery")?.spacing?.gaps[0]?.px,
    32,
  );
});

test("headless audit identifies a prep module with a null default export", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "gridlines-prep-"));
  const prep = join(folder, "prep.mts");
  const output = join(folder, "out");
  writeFileSync(prep, "export default null;\n");
  t.after(() => rmSync(folder, { recursive: true, force: true }));

  const audit = fileURLToPath(new URL("../nelcota-gridlines/scripts/audit.mts", import.meta.url));
  const result = spawnSync(process.execPath, [audit, "about:blank", output, "800", prep], {
    encoding: "utf8",
    timeout: 30_000,
    env: { ...process.env, SETTLE_MS: "0" },
  });

  assert.ifError(result.error);
  assert.equal(result.status, 2);
  assert.ok(result.stderr.includes(`Expected a default-exported function in prep module: ${prep}`));
  assert.equal(existsSync(output), false);
});

test("headless audit measures and captures standalone SVG", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "gridlines-svg-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));

  const svg = join(folder, "diagram.svg");
  writeFileSync(svg, `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300">
    <text x="24" y="54">First row</text>
    <text x="24" y="130">Second row</text>
  </svg>`);

  const audit = fileURLToPath(new URL("../nelcota-gridlines/scripts/audit.mts", import.meta.url));
  const output = join(folder, "out");
  const result = spawnSync(process.execPath, [audit, pathToFileURL(svg).href, output, "800"], {
    encoding: "utf8",
    timeout: 30_000,
    env: { ...process.env, CONTAINERS: "svg", SETTLE_MS: "0", SPACING: "", TAG: "" },
  });

  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Measured 2 alignment rows/);
  assert.ok(existsSync(join(output, "diagram-svg-800.png")));
});

test("the headless audit distinguishes empty, clean and strict deviation results", (t) => {
  const output = mkdtempSync(join(tmpdir(), "gridlines-status-"));
  t.after(() => {
    for (const file of readdirSync(output)) unlinkSync(join(output, file));
    rmdirSync(output);
  });
  const audit = fileURLToPath(new URL("../nelcota-gridlines/scripts/audit.mts", import.meta.url));
  const page = `data:text/html,${encodeURIComponent('<main id="target"><p>One row</p><p>Second row</p></main>')}`;
  const run = (tag: string, containers: string, spacing: string, strict = false) => {
    const result = spawnSync(
      process.execPath,
      [audit, page, output, "800", ...(strict ? ["--strict"] : [])],
      {
        encoding: "utf8",
        timeout: 30_000,
        env: { ...process.env, SETTLE_MS: "0", TAG: tag, CONTAINERS: containers, SPACING: spacing },
      },
    );
    assert.ifError(result.error);
    return result;
  };

  const empty = run("empty", "#missing", "[]");
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /No measurements/);
  assert.match(empty.stdout, /Measured 0 alignment rows and 0 gaps/);
  const report = readdirSync(output).find((file) => file.endsWith("-empty.json"));
  assert.ok(report);
  assert.deepEqual(JSON.parse(readFileSync(join(output, report), "utf8")), []);

  const clean = run("clean", "#target", "[]", true);
  assert.equal(clean.status, 0, clean.stderr);
  assert.match(clean.stdout, /Measured 2 alignment rows and 0 gaps\. Deviations: 0/);

  const unmatched = run("unmatched", "#target", '[{"selector":"#missing","row":1}]', true);
  assert.equal(unmatched.status, 1);
  assert.match(unmatched.stderr, /SPACING selector matched no containers: #missing/);
  assert.match(unmatched.stdout, /Deviations: 0/);

  const unmeasuredAxis = run("unmeasured-axis", "#target", '[{"selector":"#target","column":20}]', true);
  assert.equal(unmeasuredAxis.status, 1);
  assert.match(unmeasuredAxis.stderr, /no measurable column pairs in: #target/);
  assert.match(unmeasuredAxis.stdout, /Measured 2 alignment rows and 0 gaps\. Deviations: 0/);

  const spacing = JSON.stringify([{ selector: "#target", row: 1 }]);
  const auditOnly = run("audit", "#target", spacing);
  assert.equal(auditOnly.status, 0, auditOnly.stderr);
  assert.match(auditOnly.stdout, /Deviations: [1-9]/);

  const strict = run("strict", "#target", spacing, true);
  assert.equal(strict.status, 1);
  assert.match(strict.stdout, /Deviations: [1-9]/);
});

test("strict mode reports partially measured selectors across containers, references and spacing", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "gridlines-partial-"));
  t.after(() => {
    for (const name of readdirSync(folder)) unlinkSync(join(folder, name));
    rmdirSync(folder);
  });
  const html = join(folder, "partial.html");
  const plan = join(folder, "plan.json");
  writeFileSync(html, `
    <style>.scope{display:grid;gap:10px}.scope[hidden]{display:none}p{margin:0}</style>
    <div id="anchor">Reference</div>
    <section class="scope" id="shown"><p class="check" id="visible">First</p><p>Second</p></section>
    <section class="scope" id="hidden" hidden><p class="check" id="hidden-target">Hidden</p><p>Second</p></section>
  `);
  writeFileSync(plan, JSON.stringify({
    containers: ".scope", spacing: [{ selector: ".scope", row: 10 }],
    alignment: [{ selector: ".check", reference: "#anchor", edge: "left" }],
    viewports: { desktop: { width: 800 } },
  }));
  const audit = fileURLToPath(new URL("../nelcota-gridlines/scripts/audit.mts", import.meta.url));
  const result = spawnSync(process.execPath, [audit, pathToFileURL(html).href, folder, "--plan", plan, "--strict"], {
    encoding: "utf8", timeout: 30_000, env: { ...process.env, SETTLE_MS: "0" },
  });
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /CONTAINERS measured 1\/2/);
  assert.match(result.stderr, /ALIGNMENT measured 1\/2/);
  assert.match(result.stderr, /SPACING found 1\/2/);
  const manifest = JSON.parse(readFileSync(join(folder, "gridlines.json"), "utf8"));
  const [viewport] = manifest.viewports as ViewportReport[];
  assert.ok(viewport?.coverageReport);
  const report = JSON.parse(readFileSync(join(folder, viewport.coverageReport), "utf8"));
  assert.equal(report.status, "partial");
  assert.deepEqual(report.coverage, viewport.coverage);
  assert.deepEqual(viewport.coverage?.map(({ source, matched, measured, skipped }) =>
    [source, matched, measured, skipped[0]?.reason]), [
    ["CONTAINERS", 2, 1, "hidden-or-boxless"], ["ALIGNMENT", 2, 1, "hidden-or-boxless"],
    ["SPACING", 2, 1, "hidden-or-boxless"],
  ]);
});

test("strict mode accepts explicit containers scrolled out of a horizontal scroller", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "gridlines-clipped-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const html = join(folder, "carousel.html");
  const items = [1, 2, 3, 4, 5, 6].map((index) => `<div style="flex:0 0 150px"><nav id="item${index}">
    <a style="display:block;padding:8px 12px">Home</a><a style="display:block;padding:8px 12px">Projects</a></nav></div>`);
  writeFileSync(html, `<div style="display:flex;overflow-x:auto;width:400px;gap:10px">${items.join("")}</div>`);
  const audit = fileURLToPath(new URL("../nelcota-gridlines/scripts/audit.mts", import.meta.url));
  const result = spawnSync(process.execPath, [audit, pathToFileURL(html).href, folder, "800", "--strict"], {
    encoding: "utf8", timeout: 30_000, env: { ...process.env, SETTLE_MS: "0", TAG: "", CONTAINERS: "nav" },
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  const file = readdirSync(folder).find((name) => name.endsWith("-coverage.json"));
  assert.ok(file);
  const report = JSON.parse(readFileSync(join(folder, file), "utf8"));
  assert.equal(report.status, "measured");
  assert.deepEqual(report.coverage[0].skipped.map(({ reason }: { reason: string }) => reason),
    ["clipped", "clipped", "clipped"]);
});

test("strict mode refuses conflicting gap expectations and still measures the independent axis", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "gridlines-conflict-"));
  t.after(() => {
    for (const name of readdirSync(folder)) unlinkSync(join(folder, name));
    rmdirSync(folder);
  });
  const html = join(folder, "conflict.html");
  writeFileSync(html, `
    <style>#cards{display:grid;grid-template-columns:50px 50px;gap:20px 12px}</style>
    <section id="cards" class="group"><div>A</div><div>B</div><div>C</div><div>D</div></section>
  `);
  const audit = fileURLToPath(new URL("../nelcota-gridlines/scripts/audit.mts", import.meta.url));
  const result = spawnSync(process.execPath, [audit, pathToFileURL(html).href, folder, "800", "--strict"], {
    encoding: "utf8", timeout: 30_000,
    env: { ...process.env, SETTLE_MS: "0", CONTAINERS: "#cards",
      SPACING: JSON.stringify([{ selector: "#cards", row: 10, column: 12 }, { selector: ".group", row: 20 }]) },
  });
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /conflicting row expectations in #cards \(10px\), \.group \(20px\)/);
  const reports: GridlinesReport[] = JSON.parse(readFileSync(join(folder, "conflict-html-800.json"), "utf8"));
  assert.deepEqual(reports[0]?.spacing?.gaps.map(({ axis, px }) => [axis, px]), [["column", 12], ["column", 12]]);
  const coverage = JSON.parse(readFileSync(join(folder, "conflict-html-800-coverage.json"), "utf8"));
  assert.equal(coverage.status, "partial");
  assert.deepEqual(coverage.coverage.filter(({ axis }: { axis?: string }) => axis === "row")
    .map(({ expectedPx, measured, skipped }: { expectedPx: number; measured: number; skipped: { reason: string }[] }) =>
      [expectedPx, measured, skipped[0]?.reason]), [
    [10, 0, "conflicting-expectations"], [20, 0, "conflicting-expectations"],
  ]);
});

test("uses bounded stable artifact names for distinct inline URLs", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "gridlines-artifacts-"));
  t.after(() => {
    for (const name of readdirSync(folder)) unlinkSync(join(folder, name));
    rmdirSync(folder);
  });
  const audit = fileURLToPath(new URL("../nelcota-gridlines/scripts/audit.mts", import.meta.url));
  const run = (marker: string) => {
    const url = "data:text/html," + encodeURIComponent(`<!--${"a".repeat(600)}${marker}--><section id="layout">
      <p>Alpha</p><p>Beta</p></section>`);
    const result = spawnSync(process.execPath, [audit, url, folder, "800"], {
      encoding: "utf8", timeout: 30_000, env: { ...process.env, SETTLE_MS: "0", CONTAINERS: "#layout" },
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
  };
  run("first");
  run("second");
  run("first");
  const files = readdirSync(folder);
  assert.equal(files.length, 6);
  assert.equal(files.filter((file) => /^inline-[a-f0-9]{12}-800\.png$/.test(file)).length, 2);
  assert.equal(files.filter((file) => file.endsWith("-coverage.json")).length, 2);
});

test("strict mode ignores the audited page's console warnings", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "gridlines-page-warnings-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));

  const page = join(folder, "example.html");
  writeFileSync(page, `<!doctype html>
    <main><p>First row</p><p>Second row</p></main>
    <script>
      const main = document.querySelector("main");
      const measure = main.getBoundingClientRect.bind(main);
      main.getBoundingClientRect = () => {
        console.warn("[gridlines] message from the audited page");
        return measure();
      };
    </script>`);

  const audit = fileURLToPath(new URL("../nelcota-gridlines/scripts/audit.mts", import.meta.url));
  const result = spawnSync(
    process.execPath,
    [audit, pathToFileURL(page).href, join(folder, "out"), "800", "--strict"],
    {
      encoding: "utf8",
      timeout: 30_000,
      env: { ...process.env, CONTAINERS: "main", SETTLE_MS: "0", SPACING: "" },
    },
  );

  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  assert.match(result.stdout, /Measured 2 alignment rows and 0 gaps\. Deviations: 0/);
});

test("compares responsive plans and reports a regression only on the affected viewport", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "gridlines-comparison-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));

  const page = join(folder, "cards.html");
  const plan = join(folder, "plan.json");
  writeFileSync(plan, JSON.stringify({
    containers: "#cards",
    spacing: [{ selector: "#cards", row: 12 }],
    viewports: { phone: { width: 390, height: 844 }, desktop: { width: 1000 } },
  }));

  const audit = fileURLToPath(new URL("../nelcota-gridlines/scripts/audit.mts", import.meta.url));
  const compare = fileURLToPath(new URL("../nelcota-gridlines/scripts/compare.mts", import.meta.url));

  function capture(output: string, mobileGap: number, desktopGap: number) {
    writeFileSync(page, `<!doctype html>
      <style>
        #cards { display: flex; flex-direction: column; gap: ${mobileGap}px; }
        @media (min-width: 700px) { #cards { gap: ${desktopGap}px; } }
      </style>
      <main id="cards"><article>One</article><article>Two</article></main>`);

    const result = spawnSync(
      process.execPath,
      [audit, pathToFileURL(page).href, output, "--plan", plan],
      { encoding: "utf8", timeout: 30_000, env: { ...process.env, SETTLE_MS: "0", TAG: "" } },
    );
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(existsSync(join(output, "cards-html-phone-390x844.png")));
    assert.ok(existsSync(join(output, "cards-html-desktop-1000x900.json")));
    return join(output, "gridlines.json");
  }

  const before = capture(join(folder, "before"), 12, 20);
  const after = capture(join(folder, "after"), 20, 12);
  const result = spawnSync(process.execPath, [compare, before, after], {
    encoding: "utf8",
    timeout: 30_000,
  });

  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  const { comparisons, missingInBefore, missingInAfter, unmeasured, incomplete } = JSON.parse(result.stdout);
  assert.deepEqual([missingInBefore, missingInAfter, unmeasured, incomplete], [[], [], [], []]);
  assert.equal(comparisons[0].name, "phone");
  assert.deepEqual(comparisons[0].added.map(({ changePx }: { changePx: number }) => changePx), [8]);
  assert.deepEqual(comparisons[0].resolved, []);
  assert.equal(comparisons[1].name, "desktop");
  assert.deepEqual(comparisons[1].resolved.map(({ changePx }: { changePx: number }) => changePx), [8]);
  assert.deepEqual(comparisons[1].added, []);
  const gated = spawnSync(process.execPath, [compare, before, after, "--fail-on-regression"], { encoding: "utf8" });
  assert.equal(gated.status, 1, gated.stderr);
  assert.deepEqual(JSON.parse(gated.stdout).summary, {
    compared: 2, added: 1, resolved: 1, persistent: 0, improved: 0, worsened: 0, unverified: 0, missingChecks: 0, complete: true,
  });
});

test("regression checks compare absolute errors before rounding and flag missing evidence", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "gridlines-trend-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const compare = fileURLToPath(new URL("../nelcota-gridlines/scripts/compare.mts", import.meta.url));
  function manifest(value: number, key = "gap") {
    const measurements = [{ key, location: "Cards", measuredPx: value, expectedPx: 20, miss: true }];
    const viewport = { name: "phone", width: 390, height: 844, measured: 1, diagnostics: [],
      report: "", screenshot: "", measurements, deviations: gridlineDeviations(measurements, new Map()) };
    const file = join(folder, key + value + ".json");
    writeFileSync(file, JSON.stringify({ version: 2, viewports: [viewport] }));
    return file;
  }
  const run = (after: string) => spawnSync(process.execPath,
    [compare, manifest(24), after, "--fail-on-regression"], { encoding: "utf8" });
  for (const [value, trend, status] of [[18, "improved", 0], [15, "stable", 0], [14.999, "worsened", 1]] as const) {
    const result = run(manifest(value));
    assert.equal(result.status, status, result.stderr);
    assert.equal(JSON.parse(result.stdout).comparisons[0].persistent[0].trend, trend);
  }
  const unmatched = run(manifest(24, "different"));
  assert.equal(unmatched.status, 1);
  assert.equal(JSON.parse(unmatched.stdout).summary.complete, false);
  const invalid = join(folder, "invalid.json");
  const data = JSON.parse(readFileSync(manifest(24), "utf8"));
  const moreChecks = join(folder, "more-checks.json");
  data.viewports[0].measurements.push({ key: "extra", location: "Toolbar", measuredPx: 8, expectedPx: 8, miss: false });
  data.viewports[0].measured++;
  writeFileSync(moreChecks, JSON.stringify(data));
  const dropped = spawnSync(process.execPath, [compare, moreChecks, manifest(24), "--fail-on-regression"],
    { encoding: "utf8" });
  assert.equal(dropped.status, 1);
  assert.deepEqual(JSON.parse(dropped.stdout).comparisons[0].missingChecks, ["Toolbar"]);
  data.viewports[0].deviations = [];
  writeFileSync(invalid, JSON.stringify(data));
  assert.equal(run(invalid).status, 2);
});

test("CLI links annotated crops to visible deviations and lists offscreen findings", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "gridlines-evidence-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const page = join(folder, "toolbar.html");
  const plan = join(folder, "plan.json");
  const audit = fileURLToPath(new URL("../nelcota-gridlines/scripts/audit.mts", import.meta.url));
  writeFileSync(page, `<!doctype html>
    <style>
      body { margin: 0; font: 16px system-ui; }
      #toolbar, #offscreen { margin-left: 40px; }
      #panel { margin-left: 28px; }
      #offscreen { margin-top: 700px; }
    </style>
    <header id="toolbar">Orders toolbar</header>
    <main id="panel">Results panel</main>
    <div id="offscreen">Below the fold</div>`);
  writeFileSync(plan, JSON.stringify({
    alignment: [{ selector: "#toolbar, #offscreen", reference: "#panel", edge: "left" }],
    viewports: { phone: { width: 390, height: 440 } },
  }));

  const result = spawnSync(process.execPath,
    [audit, pathToFileURL(page).href, folder, "--plan", plan, "--strict", "--evidence"],
    { encoding: "utf8", timeout: 30_000, env: { ...process.env, SETTLE_MS: "0", TAG: "" } });
  assert.ifError(result.error);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /2 explicit reference checks\. Deviations: 2/);
  const { viewport, findings } = JSON.parse(
    readFileSync(join(folder, "toolbar-html-phone-390x440-findings.json"), "utf8"),
  );
  assert.deepEqual(viewport, { width: 390, height: 440 });
  assert.equal(findings.length, 2);
  const [visible, offscreen] = findings;
  assert.match(visible.measurement.location, /#toolbar/);
  assert.deepEqual([visible.measurement.measuredPx, visible.measurement.expectedPx], [40, 28]);
  const crop = readFileSync(join(folder, visible.file));
  assert.equal(crop.toString("ascii", 12, 16), "IHDR");
  assert.equal(crop.readUInt32BE(16), 780);
  assert.ok(crop.readUInt32BE(20) < 880);
  assert.equal(offscreen.reason, "outside-capture");
  assert.equal(offscreen.file, undefined);

  const manifest = JSON.parse(readFileSync(join(folder, "gridlines.json"), "utf8"));
  assert.equal(manifest.version, 2);
  assert.deepEqual(manifest.viewports[0].deviations.map(({ evidence }: { evidence?: string }) => evidence),
    [visible.file, undefined]);
});

test("comparison separates an unmatched selector from a resolved deviation", () => {
  const baseline: ViewportReport = {
    name: "desktop",
    width: 1440,
    height: 900,
    report: "desktop.json",
    screenshot: "desktop.png",
    measured: 2,
    diagnostics: [],
    deviations: [{ key: "cards-gap", location: "Cards", changePx: 8 }],
  };
  const changed: ViewportReport = {
    ...baseline,
    measured: 1,
    diagnostics: ["[gridlines] SPACING selector matched no containers: .cards"],
    deviations: [],
  };
  const comparison = compareManifests([baseline], [changed]);

  assert.deepEqual(comparison.comparisons, []);
  assert.deepEqual(comparison.incomplete, [{
    name: "desktop", width: 1440, height: 900, before: [], after: changed.diagnostics,
  }]);
});

test("the headless audit rejects invalid input with exit code 2 before capturing", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "gridlines-input-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const audit = fileURLToPath(new URL("../nelcota-gridlines/scripts/audit.mts", import.meta.url));
  const page = "data:text/html," + encodeURIComponent("<main><p>One</p><p>Two</p></main>");
  const output = join(folder, "out");
  const plan = join(folder, "plan.json");
  writeFileSync(plan, JSON.stringify({ viewports: { phone: { width: 390, aligment: [] } } }));
  const cases: [string[], Record<string, string>, RegExp][] = [
    [[page, output, "--plan", plan], {}, /Unknown key "aligment" in viewports\.phone/],
    [[page, output, "abc"], {}, /Width must be an integer from 200 to 4000 CSS px, got: abc/],
    [[page, output, "390px"], {}, /Width must be an integer/],
    [[page, output, "1e3"], {}, /Width must be an integer from 200 to 4000 CSS px, got: 1e3/],
    [[page, output, "0390"], {}, /Width must be an integer from 200 to 4000 CSS px, got: 0390/],
    [[page, output, " 800"], {}, /Width must be an integer/],
    [[page, output, "800.0"], {}, /Width must be an integer/],
    [[page, output, "--plan="], {}, /--plan needs a plan file[\s\S]*usage:/],
    [[page, output, "800", "--nope"], {}, /Unknown option '--nope'[\s\S]*usage:/],
    [[page, output, "800"], { SCHEME: "blue" }, /SCHEME must be light, dark or no-preference, got: blue/],
    [[page, output, "800"], { SETTLE_MS: "soon" }, /SETTLE_MS must be a non-negative number/],
    [[page, output, "800"], { SPACING: "{" }, /SPACING must be valid JSON/],
    [[page, output, "800"], { ALIGNMENT: "[" }, /ALIGNMENT must be valid JSON/],
    [[page, output, "800"], { CONTAINERS: "[[" }, /Invalid Gridlines options: SyntaxError: .*'\[\[' is not a valid selector/],
    [[page, output, "800"], { SPACING: '[{"selector":"main"}]' }, /Invalid Gridlines options: TypeError: Each spacing rule needs/],
    [["C:\\pages\\index.html", output, "800"], {}, /Pass a file URL instead of a Windows path/],
    [["not a url", output, "800"], {}, /Invalid URL: not a url/],
    [[page, output, "abc"], { PW_DIR: join(folder, "missing") }, /Width must be an integer/],
    [[page, output, "800"], { PW_DIR: join(folder, "missing") }, /Could not load Playwright from .*missing/],
    [[page, output, "800"], { CHROMIUM_PATH: join(folder, "missing-chromium.exe") }, /Could not launch Chromium/],
  ];

  for (const [args, env, message] of cases) {
    const result = spawnSync(process.execPath, [audit, ...args], {
      encoding: "utf8", timeout: 30_000,
      env: { ...process.env, SETTLE_MS: "0", CONTAINERS: "", SPACING: "", ALIGNMENT: "", SCHEME: "", ...env },
    });
    assert.ifError(result.error);
    assert.equal(result.status, 2, `${args.join(" ")} ${JSON.stringify(env)}\n${result.stderr}`);
    assert.match(result.stderr, message);
    assert.doesNotMatch(result.stderr, /\n\s+at /, "input errors should not print a stack trace");
    assert.equal(existsSync(output), false);
  }
});

test("the headless audit reports load and prep failures with exit code 3", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "gridlines-failure-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const audit = fileURLToPath(new URL("../nelcota-gridlines/scripts/audit.mts", import.meta.url));
  const compare = fileURLToPath(new URL("../nelcota-gridlines/scripts/compare.mts", import.meta.url));
  const env = { ...process.env, SETTLE_MS: "0", TAG: "", CONTAINERS: "", SPACING: "", ALIGNMENT: "" };

  const missing = join(folder, "single");
  const unreachable = spawnSync(process.execPath,
    [audit, pathToFileURL(join(folder, "missing.html")).href, missing, "800"], { encoding: "utf8", timeout: 30_000, env });
  assert.ifError(unreachable.error);
  assert.equal(unreachable.status, 3, unreachable.stderr);
  assert.match(unreachable.stderr, /^Could not load file:.*missing\.html: net::ERR_FILE_NOT_FOUND/);
  assert.doesNotMatch(unreachable.stderr, /\n\s+at /);
  assert.equal(existsSync(missing), false);

  const html = join(folder, "page.html");
  const plan = join(folder, "plan.json");
  const prep = join(folder, "prep.mts");
  writeFileSync(html, '<main id="main"><p>One</p><p>Two</p></main>');
  writeFileSync(plan, JSON.stringify({ containers: "#main",
    viewports: { desktop: { width: 1000 }, phone: { width: 390 } } }));
  writeFileSync(prep, `export default async (page) => {
    if (page.viewportSize().width < 500) throw new Error("menu button not found");
  };\n`);
  const output = join(folder, "plan");
  const failed = spawnSync(process.execPath, [audit, pathToFileURL(html).href, output, "--plan", plan, "--prep", prep],
    { encoding: "utf8", timeout: 30_000, env });
  assert.ifError(failed.error);
  assert.equal(failed.status, 3, failed.stderr);
  assert.match(failed.stderr, /The prep module failed: menu button not found \(viewport "phone"\)/);
  const manifest = JSON.parse(readFileSync(join(output, "gridlines.json"), "utf8"));
  assert.deepEqual(manifest.error, { viewport: "phone", message: "The prep module failed: menu button not found" });
  assert.deepEqual(manifest.viewports.map(({ name }: ViewportReport) => name), ["desktop"]);
  assert.ok(existsSync(join(output, "page-html-desktop-1000x900.png")));

  const result = spawnSync(process.execPath, [compare, join(output, "gridlines.json"), join(output, "gridlines.json")],
    { encoding: "utf8", timeout: 30_000 });
  assert.equal(result.status, 0, result.stderr);
  const { failed: failures, missingInAfter } = JSON.parse(result.stdout);
  assert.deepEqual(failures.map(({ run, viewport }: { run: string; viewport: string }) => [run, viewport]),
    [["before", "phone"], ["after", "phone"]]);
  assert.deepEqual(missingInAfter, []);
});

test("a plan run that cannot write a viewport's coverage or findings still writes the error manifest", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "gridlines-late-failure-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const audit = fileURLToPath(new URL("../nelcota-gridlines/scripts/audit.mts", import.meta.url));
  const env = { ...process.env, SETTLE_MS: "0", TAG: "", CONTAINERS: "", SPACING: "", ALIGNMENT: "" };
  const html = join(folder, "page.html");
  const plan = join(folder, "plan.json");
  writeFileSync(html, '<main id="main"><p>One</p><p>Two</p></main>');
  writeFileSync(plan, JSON.stringify({ containers: "#main", spacing: [{ selector: "#main", row: 40 }],
    viewports: { desktop: { width: 1000 }, phone: { width: 390 } } }));

  for (const [blocked, extra] of [
    ["page-html-phone-390x900-coverage.json", []],
    ["page-html-phone-390x900-findings.json", ["--evidence"]],
  ] as const) {
    const output = join(folder, blocked);
    // A directory with the file's name makes that one write fail after the capture succeeded.
    mkdirSync(join(output, blocked), { recursive: true });
    const result = spawnSync(process.execPath,
      [audit, pathToFileURL(html).href, output, "--plan", plan, ...extra], { encoding: "utf8", timeout: 30_000, env });
    assert.ifError(result.error);
    assert.equal(result.status, 3, result.stderr);
    assert.match(result.stderr, /\(viewport "phone"\)/);
    assert.doesNotMatch(result.stderr, /\n\s+at /);
    const manifest = JSON.parse(readFileSync(join(output, "gridlines.json"), "utf8"));
    assert.equal(manifest.error.viewport, "phone");
    assert.deepEqual(manifest.viewports.map(({ name }: ViewportReport) => name), ["desktop"]);
  }
});

test("the headless audit reports an unwritable output folder with exit code 3", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "gridlines-unwritable-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const audit = fileURLToPath(new URL("../nelcota-gridlines/scripts/audit.mts", import.meta.url));
  const env = { ...process.env, SETTLE_MS: "0", TAG: "", CONTAINERS: "", SPACING: "", ALIGNMENT: "" };
  const html = join(folder, "page.html");
  const output = join(folder, "taken");
  writeFileSync(html, '<main id="main"><p>One</p><p>Two</p></main>');
  writeFileSync(output, "an existing file");

  const result = spawnSync(process.execPath, [audit, pathToFileURL(html).href, output, "800"],
    { encoding: "utf8", timeout: 30_000, env });
  assert.ifError(result.error);
  assert.equal(result.status, 3, result.stderr);
  assert.match(result.stderr, /^Could not write .*taken.*page-html-800\.json: /);
  assert.doesNotMatch(result.stderr, /\n\s+at /);
  assert.equal(readFileSync(output, "utf8"), "an existing file");
});

test("the documented gallery plan compares both viewports without diagnostics", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "gridlines-documented-plan-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const guide = readFileSync(new URL("../nelcota-gridlines/references/execution.md", import.meta.url), "utf8");
  const section = guide.slice(guide.indexOf("## Responsive plans and comparison"));
  const [, documentedPlan] = /```json\r?\n([\s\S]*?)```/.exec(section) ?? [];
  assert.ok(documentedPlan, "execution.md should contain the responsive plan");
  const plan = join(folder, "plan.json");
  writeFileSync(plan, "\uFEFF" + documentedPlan);

  const audit = fileURLToPath(new URL("../nelcota-gridlines/scripts/audit.mts", import.meta.url));
  const compare = fileURLToPath(new URL("../nelcota-gridlines/scripts/compare.mts", import.meta.url));
  const gallery = new URL("../nelcota-gridlines/examples/card-gallery.html", import.meta.url).href;
  const run = (output: string) => {
    const result = spawnSync(process.execPath, [audit, gallery, join(folder, output), "--plan", plan], {
      encoding: "utf8", timeout: 30_000,
      env: { ...process.env, SETTLE_MS: "0", TAG: "", CONTAINERS: "main", SPACING: "", ALIGNMENT: "" },
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr.trim(), "[gridlines] --plan ignores CONTAINERS. Put these settings in the plan.");
    return join(folder, output, "gridlines.json");
  };

  const result = spawnSync(process.execPath, [compare, run("before"), run("after")], { encoding: "utf8", timeout: 30_000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  const { comparisons, incomplete, unmeasured } = JSON.parse(result.stdout);
  assert.deepEqual([incomplete, unmeasured], [[], []]);
  assert.deepEqual(comparisons.map(({ name, persistent }: { name: string; persistent: unknown[] }) =>
    [name, persistent.length]), [["phone", 0], ["desktop", 1]]);
});

test("documented commands point at existing scripts for their working directory", () => {
  const skill = fileURLToPath(new URL("../nelcota-gridlines/", import.meta.url));
  for (const file of ["SKILL.md", "references/execution.md", "examples/sidebar.html"]) {
    const text = readFileSync(join(skill, file), "utf8");
    const scripts = [...text.matchAll(/node\s+([\w./-]*scripts\/\w+\.mts)/g)].flatMap(([, path]) => path ? [path] : []);
    assert.ok(scripts.length, `${file} should document a script command`);
    for (const script of scripts) assert.ok(existsSync(join(skill, script)), `${file}: ${script} from ${skill}`);
  }
});
