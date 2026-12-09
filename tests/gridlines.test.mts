import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import type { Page } from "playwright";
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

  const spacing = JSON.stringify([{ selector: "#target", row: 1 }]);
  const auditOnly = run("audit", "#target", spacing);
  assert.equal(auditOnly.status, 0, auditOnly.stderr);
  assert.match(auditOnly.stdout, /Deviations: [1-9]/);

  const strict = run("strict", "#target", spacing, true);
  assert.equal(strict.status, 1);
  assert.match(strict.stdout, /Deviations: [1-9]/);
});
