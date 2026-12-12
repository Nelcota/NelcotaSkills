import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { compareManifests, gridlineDeviations } from "../nelcota-gridlines/scripts/comparison.mts";
import { probeSource } from "../nelcota-gridlines/scripts/probe.mts";
import type { GridlinesOptions } from "../nelcota-gridlines/scripts/probe.mts";
import { sweepWidths } from "../nelcota-gridlines/scripts/sweep.mts";

const executablePath = process.env.CHROMIUM_PATH;
const browserOptions = executablePath ? { executablePath } : {};
const audit = fileURLToPath(new URL("../nelcota-gridlines/scripts/audit.mts", import.meta.url));
const env = { ...process.env, SETTLE_MS: "0", TAG: "", CONTAINERS: "", ALIGNMENT: "", SPACING: "", PADDING: "", REPEAT: "" };

test("layout discovery and targeted rules in Chromium", async (t) => {
  const browser = await chromium.launch(browserOptions);
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 600, height: 460 } });
  async function inspect(html: string, options: GridlinesOptions = { auto: true }) {
    await page.setContent(html);
    await page.evaluate(probeSource("audit"));
    const data = await page.evaluate((opts) => window.__gridlinesAudit(opts), { draw: false, ...options });
    const checks = data.reports.flatMap((r) => r.measurements);
    return { ...data, checks, misses: checks.filter((c) => c.miss) };
  }
  await t.test("detects a peer gap with support and explains a deviating margin", async () => {
    const { misses, diagnostics } = await inspect(`<main id="row" style="display:flex;gap:10px">
      <div>A</div><div>B</div><div id="moved" style="margin-left:6px">C</div><div>D</div><div>E</div></main>`);
    assert.deepEqual(diagnostics, []);
    const gaps = misses.filter((m) => m.category === "spacing");
    assert.equal(gaps.length, 1);
    const gap = gaps[0]!;
    assert.deepEqual([gap.measuredPx, gap.expectedPx, gap.confidence, gap.support], [16, 10, "high", { matching: 3, total: 4 }]);
    assert.ok(gap.hints?.includes("#moved [3] margin-left: 6px"));
    assert.equal(gap.referenceKeys?.length, 3);
    assert.match(gap.cause ?? "", /6px in adjacent margins/);
  });
  await t.test("ignores intentional distribution and structurally unrelated wrappers", async () => {
    const { misses } = await inspect(`<main>
      <div style="display:flex;gap:10px"><span>Label</span><button style="margin-left:auto">Action</button></div>
      <div style="display:flex;gap:10px;justify-content:space-between"><b>A</b><b>B</b></div>
      <div style="padding:16px"><p>Unrelated content</p></div>
    </main>`);
    assert.deepEqual(misses.filter((m) => m.category === "component" || m.category === "spacing"), []);
  });
  await t.test("skips a tied peer split and checks only the requested subtree", async () => {
    const { misses } = await inspect(`<div id="scope" style="display:flex">
      <div>A</div><div style="margin-left:10px">B</div><div style="margin-left:20px">C</div>
      <div style="margin-left:10px">D</div><div style="margin-left:20px">E</div></div>
      <div style="padding-left:80px">Outside</div>`, { auto: "#scope" });
    assert.deepEqual(misses, []);
  });
  await t.test("resolves scoped CSS lengths and Tailwind units per element and respects explicit axes", async () => {
    const { diagnostics, checks, misses } = await inspect(`<style>
      html{font-size:16px;--spacing:.25rem;--gap:calc(1rem + 4px)}
      main{display:flex;gap:24px;padding:16px 20px}#b{--spacing:5px;padding-top:20px}
      </style><main id="a"><div>A</div><div>B</div></main><main id="b"><div>C</div><div>D</div></main>`, {
      auto: true, padding: [{ selector: "main", top: "tw:4", left: "var(--gap)" }],
      spacing: [{ selector: "main", column: "--gap" }],
    });
    assert.deepEqual(diagnostics, []);
    assert.deepEqual(checks.filter((c) => c.token === "tw:4").map((c) => c.expectedPx), [16, 20]);
    assert.deepEqual(misses.map((m) => [m.token, m.expectedPx, m.measuredPx]), [["--gap", 20, 24], ["--gap", 20, 24]]);
  });
  await t.test("keeps independent padding measurements on conflict or unresolved tokens", async () => {
    const { diagnostics, checks, coverage } = await inspect('<main style="padding:10px"><div>A</div><div>B</div></main>', {
      padding: [{ selector: "main", top: 20, left: 10 }, { selector: "main", top: 11, right: "--bad" }],
      spacing: [{ selector: "main", row: "tw:2" }],
    });
    assert.equal(diagnostics.length, 4);
    assert.deepEqual(coverage.filter((c) => c.edge === "top").map((c) => c.measured), [0, 0]);
    assert.deepEqual(checks.map((c) => [c.location, c.miss]), [["main / padding-left", false]]);
  });
  await t.test("compares repeated components and their nested parts against the majority", async () => {
    const html = '<main id="collection">' + ["one","two","three","four"].map((id) => `
      <div class="card" id="${id}" style="padding:10px;padding-left:${id === "four" ? 18 : 10}px">
        <h2 class="label" style="margin:0">${id}</h2></div>`).join("") + "</main>";
    for (const opts of [{ auto: true }, { repeat: [{ selector: ".card", part: ".label" }] }]) {
      const { misses } = await inspect(html, opts);
      const peers = misses.filter((m) => m.category === "component");
      assert.equal(peers.length, 2);
      assert.ok(peers.every((c) => c.measuredPx === 18 && c.expectedPx === 10 && c.confidence === "high"));
    }
    const { diagnostics } = await inspect(html, { repeat: [{ selector: ".card", part: ".missing" }] });
    assert.match(diagnostics[0]?.reason ?? "", /part-must-match/);
  });
  await t.test("checks root overflow, clipped content, overlap, symmetry and scrollable exceptions", async () => {
    const { misses } = await inspect(`
      <div style="width:720px">Wide</div>
      <div id="clip" style="width:100px;overflow:hidden"><div style="width:160px">Hidden</div></div>
      <div id="scroll" style="width:100px;overflow:auto"><div style="width:160px">Scrollable</div></div>
      <div id="bad" style="display:flex;padding-left:12px">
        <div style="width:30px">A</div><div style="width:30px;margin-left:-9px">B</div></div>`);
    assert.ok(misses.some((m) => m.category === "overflow" && m.measuredPx >= 120));
    assert.ok(misses.some((m) => m.category === "clipping" && m.measuredPx === 60));
    assert.ok(misses.some((m) => m.category === "overlap" && m.measuredPx === 9));
    assert.ok(misses.some((m) => m.basis === "symmetry" && m.confidence === "low"));
    assert.ok(!misses.some((m) => m.location.includes("#scroll")));
  });
  await t.test("a horizontal shift preserves overlap coverage and verifies a corrected pair", async () => {
    const capture = async (shift: number) => {
      const { checks } = await inspect(`<div id="row" style="display:flex;gap:10px">
        <div id="a" style="width:90px;height:20px">A</div>
        <div id="b" style="width:90px;height:20px;transform:translateX(${shift}px)">B</div>
        <div id="c" style="width:90px;height:20px">C</div></div>`);
      return { name: "test", width: 600, height: 460, report: "", screenshot: "", measured: checks.length,
        measurements: checks, deviations: gridlineDeviations(checks, new Map()), diagnostics: [] };
    };
    const [result] = compareManifests([await capture(-18)], [await capture(0)]).comparisons;
    assert.ok(result?.resolved.some((m) => m.location.includes("overlap")));
    assert.deepEqual(result?.missingChecks, []);
    assert.deepEqual(result?.unverified, []);
  });
  await t.test("optical checks use text ink and an SVG's drawn center with an opt-out", async () => {
    const html = `<nav style="font:32px serif;width:300px;height:140px">
      <div id="text">Hello</div><svg id="icon" width="24" height="24"><rect x="2" y="4" width="8" height="16"/></svg></nav>`;
    const { checks, misses } = await inspect(html);
    assert.ok(checks.some((m) => m.location.includes("Hello") && m.basis === "ink"));
    assert.ok(misses.some((m) => m.category === "optical" && m.location.includes("SVG") && m.measuredPx === -6));
    assert.ok((await inspect(html, { auto: true, optical: false })).checks.every((m) => m.category !== "optical"));
  });
  await t.test("rejects misspelled settings before running any new checks", async () => {
    for (const input of [{ padding: [{ selector: "main", lft: 8 }] }, { auto: "" }, { optical: 1 },
      { repeat: [{ selector: "div", parts: "h2" }] }, { spacing: [{ selector: "main", row: "12px" }] }]) {
      await assert.rejects(page.evaluate((options) => Reflect.apply(window.__gridlinesAudit, window, [options]), input));
    }
  });
});

test("live guides track DOM edits, scroll and resize, stop cleanly and avoid feedback loops", async (t) => {
  const browser = await chromium.launch(browserOptions);
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<main style="padding:10px;height:1800px">Live</main>');
  await page.evaluate(probeSource());
  await page.evaluate(() => {
    const events: number[] = [];
    Object.assign(window, { events });
    window.__gridlinesLive({ padding: [{ selector: "main", left: 16 }] }, ({ reports }) => {
      events.push(reports[0]!.measurements[0]!.measuredPx);
    });
  });
  const eventCount = () => page.evaluate(() => Reflect.get(window, "events").length as number);
  await page.locator("main").evaluate((el) => { el.style.paddingLeft = "23px"; });
  await page.waitForFunction(() => Reflect.get(window, "events").at(-1) === 23);
  const count = await eventCount();
  await page.evaluate(() => scrollTo(0, 100));
  await page.waitForFunction((n) => Reflect.get(window, "events").length > n, count);
  const afterScroll = await eventCount();
  await page.setViewportSize({ width: 540, height: 640 });
  await page.waitForFunction((n) => Reflect.get(window, "events").length > n, afterScroll);
  await page.waitForTimeout(100);
  const stable = await eventCount();
  await page.waitForTimeout(100);
  assert.equal(await eventCount(), stable);
  assert.equal(await page.locator("[data-gridline]").count(), 2);
  await page.evaluate(() => { window.__gridlinesStop?.(); document.body.append("new"); });
  await page.waitForTimeout(80);
  assert.equal(await eventCount(), stable);
  assert.equal(await page.locator("[data-gridline]").count(), 0);
});

test("sweep refines a breakpoint, saves a replayable plan and renders a safe interactive report", async (t) => {
  for (const input of ["", "640", "200,200", "390,4001", "400,word", "200,0500"]) {
    assert.throws(() => sweepWidths(input));
  }
  const dir = mkdtempSync(join(tmpdir(), "gridlines-sweep-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const fixture = join(dir, "fixture.html");
  writeFileSync(fixture, `<style>main {padding:12px;--pad:12px} @media(min-width:641px){main {padding-left:18px}}</style>
    <main aria-label="&lt;/script&gt;&lt;script&gt;window.injected=1&lt;/script&gt;">Cards</main>`);
  const start = (args: string[], out: string) => spawnSync(process.execPath,
    [audit, pathToFileURL(fixture).href, out, ...args],
    { encoding: "utf8", timeout: 45000, env: { ...env, PADDING: '[{"selector":"main","left":"--pad"}]' } });
  const run = start(["--sweep", "638,644", "--refine", "--html", "--strict"], dir);
  assert.equal(run.status, 1, run.stderr);
  const json = (file: string) => JSON.parse(readFileSync(join(dir, file), "utf8"));
  const manifest = json("gridlines.json");
  assert.equal(manifest.transitions.length, 1);
  assert.deepEqual([manifest.transitions[0].from, manifest.transitions[0].to], [640, 641]);
  const plan = json("sweep-plan.json");
  assert.equal(plan.viewports.w641.padding[0].left, "--pad");
  assert.deepEqual(Object.keys(plan.viewports), manifest.viewports.map((v: {name: string}) => v.name));
  const replay = start(["--plan", join(dir, "sweep-plan.json")], join(dir, "replay"));
  assert.equal(replay.status, 0, replay.stderr);
  assert.equal(json("replay/gridlines.json").viewports.length, manifest.viewports.length);
  const browser = await chromium.launch(browserOptions);
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 860 } });
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(join(dir, "gridlines.html")).href);
  assert.equal(await page.evaluate(() => Reflect.get(window, "injected")), undefined);
  assert.deepEqual(errors, []);
  assert.ok(await page.locator("img").evaluate((el) => (el as HTMLImageElement).naturalWidth > 0));
  assert.equal(await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].some((face) => face.family.includes("Geist Mono") && face.weight === "300" && face.status === "loaded");
  }), true);
  const crop = await page.locator(".preview.crop").getAttribute("href");
  assert.ok(crop && crop.endsWith("finding-1.png"));
  await page.getByRole("button", { name: "Full viewport" }).click();
  assert.notEqual(await page.locator(".preview").getAttribute("href"), crop);
  await page.getByRole("button", { name: "Close-up" }).click();
  assert.equal(await page.getByText("Open PNG").getAttribute("href"), new URL(crop, page.url()).href);
  await page.locator("#theme").click();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "light");
  await page.locator("#files summary").click();
  assert.ok(await page.locator("#links").isVisible());
  await page.keyboard.press("Escape");
  assert.ok(await page.locator("#links").isHidden());
  await page.keyboard.press("/");
  assert.ok(await page.locator("#search").evaluate((el) => el === document.activeElement));
  assert.ok(await page.locator("#jump").isVisible());
  assert.equal(await page.locator(".finding").count(), 1);
  await page.locator("#confidence").selectOption("low");
  assert.equal(await page.locator(".finding").count(), 0);
  await page.locator("#clear").click();
  await page.locator("#search").fill("--pad");
  assert.equal(await page.locator(".finding").count(), 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await page.locator("#widths button").first().click();
  assert.equal(await page.locator(".finding").count(), 0);
  assert.ok(await page.locator("aside").isHidden());
  assert.equal(await page.locator("#detail h2").textContent(), "No deviations");
  assert.deepEqual(errors, []);
});
