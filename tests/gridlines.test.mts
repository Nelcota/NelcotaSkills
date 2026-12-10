import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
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
    assert.ok(await page.locator("html > [data-gridline]").count());
  });

  await t.test("rejects null options at the browser boundary", async () => {
    await load(page, "<nav><p>First row</p><p>Second row</p></nav>");
    const cases = [
      [null, /Gridlines options must be an object/],
      [{ draw: null }, /Gridlines draw option must be a boolean/],
      [{ containers: null }, /Gridlines containers option must be a selector string/],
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
        <p>One</p><p>Two</p>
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

      const guides = dialog.locator("[data-gridline]");
      const guideCount = await guides.count();
      assert.ok(guideCount > 0);
      assert.equal(
        await guides.first().evaluate((el) => el.getBoundingClientRect().left),
        report.x + report.lines.lead,
      );
      await measure(page);
      assert.equal(await guides.count(), guideCount);
      await measure(page, { draw: false });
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
      [before, changed, "reference-changed"],
      [repeated, repeatedFixed, "ambiguous"],
      [legacy, fixed, "legacy-manifest"],
      [before, alternateGuide, "alternate-guide"],
    ] as const) {
      const [result] = compareManifests([baseline], [current]).comparisons;
      assert.deepEqual(result?.resolved, []);
      assert.deepEqual(result?.unverified.map((issue) => issue.reason), [reason]);
    }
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
  assert.equal(result.status, 1);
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
