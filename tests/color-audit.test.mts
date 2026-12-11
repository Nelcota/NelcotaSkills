import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { contrast, hex, isLargeText, measure, over } from "../nelcota-color-audit/scripts/color.mts";
import { parseColorPlan } from "../nelcota-color-audit/scripts/plan.mts";
import type { auditColors, Check } from "../nelcota-color-audit/scripts/run.mts";

const skill = new URL("../nelcota-color-audit/", import.meta.url);
const script = fileURLToPath(new URL("scripts/audit.mts", skill));

type Report = Awaited<ReturnType<typeof auditColors>> & { passed: boolean };

function spawn(t: TestContext, page: URL | string, plan: object | "-" | URL, flags: string[] = []) {
  const output = mkdtempSync(join(tmpdir(), "nelcota-color-test-"));
  t.after(() => rmSync(output, { recursive: true, force: true }));

  const url = page instanceof URL ? page : pathToFileURL(join(output, "page.html"));
  if (typeof page === "string") writeFileSync(url, page);
  let planArgument = "-";
  if (plan instanceof URL) planArgument = fileURLToPath(plan);
  else if (plan !== "-") {
    planArgument = join(output, "plan.json");
    writeFileSync(planArgument, JSON.stringify(plan));
  }

  const result = spawnSync(process.execPath, [script, url.href, planArgument, output, ...flags],
    { encoding: "utf8", timeout: 120_000 });
  assert.ifError(result.error);
  return { ...result, output };
}

function run(t: TestContext, page: URL | string, plan: object | "-" | URL, flags: string[] = []) {
  const result = spawn(t, page, plan, flags);
  assert.notEqual(result.status, 2, result.stderr);
  assert.equal(result.stderr, "");
  const report: Report = JSON.parse(readFileSync(join(result.output, "color-audit.json"), "utf8"));
  return { status: result.status, ...report };
}

function find(checks: Check[], match: Partial<Check>) {
  return checks.filter((check) => Object.entries(match).every(([key, value]) => check[key as keyof Check] === value));
}

function page(body: string, style = "") {
  return `<!doctype html><html lang="en"><head><style>
    body { margin: 0; padding: 32px; background: #fff; color: #111; font: 16px/1.5 system-ui, sans-serif; }
    ${style}</style></head><body>${body}</body></html>`;
}

test("computes WCAG contrast without rounding", () => {
  assert.equal(contrast([0, 0, 0], [255, 255, 255]), 21);
  assert.ok(contrast([0x77, 0x77, 0x77], [255, 255, 255]) < 4.5);
  assert.ok(contrast([0x76, 0x76, 0x76], [255, 255, 255]) >= 4.5);
  assert.equal(hex(over([0, 0, 0, 0.5], [255, 255, 255])), "#808080");
  assert.equal(isLargeText(24, 400), true);
  assert.equal(isLargeText(18.67, 700), true);
  assert.equal(isLargeText(18.67, 400), false);
  assert.equal(isLargeText(18.66, 700), false);

  const mixed = measure([255, 255, 255, 1], [
    { color: [17, 17, 17], count: 90 },
    { color: [136, 136, 136], count: 10 },
  ]);
  assert.ok(mixed && mixed.worst < 4.5 && mixed.typical > 4.5 && !mixed.uniform);
});

test("validates the plan", () => {
  assert.deepEqual(parseColorPlan({}).themes, [{ name: "light", colorScheme: "light", htmlClass: null, htmlAttributes: {} }]);
  assert.throws(() => parseColorPlan({ level: "A" }), /level/);
  assert.throws(() => parseColorPlan({ states: [{ selector: "#a", states: ["pressed"] }] }), /states must list/);
  assert.throws(() => parseColorPlan({ themes: [{ name: "x" }, { name: "x" }] }), /distinct/);
});

test("passes the correct example in light and dark themes", (t) => {
  const result = run(t, new URL("examples/settings.html", skill), new URL("examples/settings.json", skill));

  assert.equal(result.status, 0);
  assert.equal(result.error, null);
  assert.equal(result.summary.failed, 0);
  for (const theme of ["light", "dark"]) {
    const kinds = new Set<string>(find(result.checks, { theme }).map(({ kind }) => kind));
    assert.deepEqual([...kinds].sort(), ["boundary", "focus-indicator", "icon", "placeholder", "text"]);
    assert.equal(find(result.checks, { theme, selector: "#delete" })[0]?.status, "exempt");
    assert.deepEqual(new Set(find(result.checks, { theme, selector: "#save" }).map(({ context }) => context)),
      new Set(["page", "hover", "focus-visible", "active"]));
  }
});

test("reports each lowered color in the broken example with evidence", (t) => {
  const example = new URL("examples/settings.html", skill);
  example.searchParams.set("variant", "broken");
  const result = run(t, example, new URL("examples/settings.json", skill));

  assert.equal(result.status, 1);
  const failed = result.checks.filter(({ status }) => status === "failed")
    .map(({ theme, context, kind, selector }) => `${theme} ${context} ${kind} ${selector}`);
  assert.deepEqual(failed, [
    "light page text body > main > p",
    "light page placeholder #display-name",
    "light page boundary #display-name",
    "light page icon #close",
    "light focus-visible focus-indicator #save",
    "light active text #save",
    "light hover text #save",
    "light hover text #guide",
    "dark page text body > main > p",
    "dark focus-visible focus-indicator #save",
  ]);
  const muted = find(result.checks, { theme: "light", kind: "text", selector: "body > main > p" })[0];
  assert.equal(muted?.foreground, "#a1a1aa");
  assert.equal(muted?.background, "#ffffff");
  assert.ok(muted?.ratio && muted.ratio < 2.6);
  assert.ok(result.checks.every(({ status, evidence }) => status !== "failed" || (evidence && existsSync(evidence))));
});

test("resolves translucent oklch text and inherited opacity", (t) => {
  const result = run(t, page(`
    <p id="oklch" style="color: oklch(0 0 0 / 0.5)">Half black in oklch</p>
    <div style="opacity: 0.5"><p id="faded" style="color: #000">Faded by its parent</p></div>
    <p id="solid" style="color: #595959">Solid gray</p>`), { autoStates: false });

  assert.equal(result.status, 1);
  for (const id of ["#oklch", "#faded"]) {
    const check = find(result.checks, { selector: id })[0];
    assert.equal(check?.status, "failed");
    assert.ok(check?.ratio && check.ratio > 3.8 && check.ratio < 4.1, `${id}: ${check?.ratio}`);
  }
  assert.equal(find(result.checks, { selector: "#solid" })[0]?.status, "passed");
});

test("asks for review when text crosses a varied background, and --strict fails it", (t) => {
  const html = page(`<p id="banner">Text that runs across a gradient into a lighter area at the end</p>`,
    "#banner { display: inline-block; padding: 8px; color: #fff; " +
    "background: linear-gradient(90deg, #111 0%, #111 60%, #bbb 100%); }");

  const result = run(t, html, { autoStates: false });
  const check: Check | undefined = find(result.checks, { selector: "#banner" })[0];
  assert.equal(result.status, 0);
  assert.equal(check?.status, "review");
  assert.ok(check?.typical && check.typical >= 4.5);
  assert.match(check?.detail ?? "", /background varies/);
  assert.equal(run(t, html, { autoStates: false }, ["--strict"]).status, 1);
});

test("measures the whole range of a smooth gradient with hundreds of colors", (t) => {
  // Every shade covers a similar share of the box, so no small set of colors stands for it.
  // Mid gray text keeps the expected result well clear of the thresholds whatever the font width.
  const html = page(`<p id="fade">Dark text over a background that fades from white to black</p>`,
    "#fade { display: inline-block; padding: 8px; color: #444; " +
    "background: linear-gradient(90deg, #fff, #000); }");

  const result = run(t, html, { autoStates: false });
  const check: Check | undefined = find(result.checks, { selector: "#fade" })[0];
  assert.ok(check, "the gradient text was measured");
  // The text fails against the middle of the gradient, so the median fails too.
  assert.equal(check.status, "failed");
  assert.ok(check.typical !== undefined && check.typical < 4.5, `median ratio was ${check.typical}`);
});

test("scrolls to text below the fold and reports text that stays covered", (t) => {
  const result = run(t, page(`
    <header style="position: fixed; inset: 0 0 auto; height: 48px; background: #fff">Site header</header>
    <div style="height: 1400px"></div>
    <p id="far" style="color: #999">Far down the page</p>
    <div style="position: relative">
      <p id="under">Hidden under a panel</p>
      <div style="position: absolute; inset: 0; background: #fff"></div>
    </div>`), { autoStates: false });

  const far = find(result.checks, { selector: "#far" })[0];
  assert.equal(far?.status, "failed");
  assert.ok(result.coverage.screens[0]!.count >= 2);
  assert.ok(result.coverage.notReached.some(({ selector, reason }) => selector === "#under" && reason === "covered"));
  assert.equal(find(result.checks, { selector: "#under" }).length, 0);
});

test("measures text that a screen edge cuts off on both screens", (t) => {
  // The paragraph is taller than the overlap between screens and straddles the first screen edge.
  const result = run(t, page(`
    <div style="height: calc(100vh - 180px)"></div>
    <p id="straddle" style="margin: 0; width: 160px; line-height: 40px; color: #999">Light text that starts on the first screen and wraps onto many lines until it ends on the second</p>
    <div style="height: 150vh"></div>`), { autoStates: false });

  assert.equal(find(result.checks, { selector: "#straddle" })[0]?.status, "failed");
  assert.ok(!result.coverage.notReached.some(({ selector }) => selector === "#straddle"));
});

test("measures open shadow roots and skips visually hidden or transparent text", (t) => {
  const result = run(t, page(`
    <p id="skeleton" style="color: transparent; background: #eee">Loading the account name</p>
    <x-card id="card"><template shadowrootmode="open"><p class="note" style="color: #aaa">Inside the shadow root</p></template></x-card>
    <button id="close" style="background: none; border: 0; color: #111" aria-label="Close">
      <span class="sr-only" style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); color: #eee">Close</span>
      <svg width="20" height="20" viewBox="0 0 20 20"><path d="M4 4l12 12" stroke="currentColor" stroke-width="2"/></svg>
    </button>`), { autoStates: false });

  const shadow = result.checks.find(({ selector }) => selector.startsWith("#card >> "));
  assert.equal(shadow?.status, "failed");
  assert.equal(find(result.checks, { kind: "text", selector: "#close > span" }).length, 0);
  assert.equal(find(result.checks, { selector: "#skeleton" }).length, 0);
  assert.ok(!result.coverage.notReached.some(({ selector }) => selector === "#skeleton"));
  assert.equal(find(result.checks, { kind: "icon", selector: "#close" })[0]?.status, "passed");
});

test("discovers controls, groups identical ones, and finds a missing focus indicator", (t) => {
  const result = run(t, page(`
    <nav>${[1, 2, 3, 4, 5].map((n) => `<a class="nav" href="#${n}">Item ${n}</a> `).join("")}</nav>
    <button id="ghost" class="ghost">Continue</button>`,
  ".nav { color: #1d4ed8 } .ghost { background: #fff; border: 1px solid #555; color: #111; } " +
  ".ghost:focus-visible { outline: none; background: #f8f8f8; }"), "-");

  assert.equal(result.status, 1);
  const nav = result.coverage.stateTargets.find(({ selector }) => selector.includes("a"));
  assert.equal(nav?.represents, 5);
  assert.equal(nav?.source, "auto");
  const focus = find(result.checks, { selector: "#ghost", kind: "focus-indicator" })[0];
  assert.equal(focus?.status, "failed");
  assert.match(focus?.detail ?? "", /no outline or ring/);
  assert.equal(find(result.checks, { selector: "body > nav > a:nth-of-type(1)", kind: "focus-indicator" })[0]?.status,
    "passed");
});

test("accepts a box-shadow focus ring and a shadow-only field boundary next to another element", (t) => {
  // The gray rule sits 5-7px left of the button, inside the strip sampled around its 4px ring.
  const result = run(t, page(`
    <input id="field" placeholder="Search" style="border: 0; box-shadow: 0 0 0 1px #767676; color: #111">
    <span style="display: inline-block; width: 2px; height: 40px; margin: 0 5px 0 16px; background: #777;
      vertical-align: middle"></span><button id="ring" style="border: 0; background: #111; color: #fff">Go</button>`,
  "#field::placeholder { color: #6b6b6b } #ring:focus-visible { outline: none; box-shadow: 0 0 0 2px #fff, 0 0 0 4px #2563eb; }"),
  { states: [{ selector: "#ring", states: ["focus-visible"] }], autoStates: false });

  assert.equal(result.status, 0, JSON.stringify(result.checks.filter(({ status }) => status !== "passed")));
  assert.match(find(result.checks, { kind: "boundary" })[0]?.detail ?? "", /box-shadow ring/);
  const ring = find(result.checks, { kind: "focus-indicator", selector: "#ring" })[0];
  assert.equal(ring?.status, "passed");
  assert.match(ring?.detail ?? "", /box-shadow ring/);
});

test("reports an ambiguous state selector as unmeasured", (t) => {
  const result = run(t, page("<button>One</button><button>Two</button>"),
    { states: [{ selector: "button", states: ["hover"] }], autoStates: false });

  assert.equal(result.status, 0);
  assert.match(find(result.checks, { status: "unmeasured" })[0]?.detail ?? "", /matched 2 elements/);
});

test("applies a class-based theme", (t) => {
  const html = page('<p id="copy">Theme text</p>', ".dark body { background: #111; } .dark #copy { color: #333; }");
  const light = run(t, html, { autoStates: false });
  // A theme name with path separators still gets a screenshot inside the output folder.
  const name = "dark/high contrast: on";
  const dark = run(t, html, { autoStates: false, themes: [{ name, htmlClass: "dark" }] });

  assert.equal(light.status, 0);
  assert.equal(dark.status, 1);
  const copy = find(dark.checks, { selector: "#copy" })[0];
  assert.equal(copy?.theme, name);
  assert.match(copy.evidence ?? "", /dark-high-contrast-on-screen-1\.png$/);
  assert.ok(existsSync(copy.evidence!));
});

test("rejects an invalid plan with exit code 2", (t) => {
  const result = spawn(t, page("<p>Text</p>"), { scope: "" });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /scope must be/);
});
