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
  // Screenshots are named after the theme, so two names must not map to one file.
  assert.throws(() => parseColorPlan({ themes: [{ name: "a/b" }, { name: "a-b" }] }), /same file name/);
  assert.throws(() => parseColorPlan({ themes: [{ name: "Dark" }, { name: "dark" }] }), /same file name/);
  assert.throws(() => parseColorPlan({ themes: [{ name: "x", htmlClass: "dark mode" }] }), /htmlClass/);
  assert.throws(() => parseColorPlan({ themes: [{ name: "x", htmlAttributes: { "data theme": "dark" } }] }),
    /htmlAttributes/);
  assert.equal(parseColorPlan({ themes: [{ name: "x", htmlAttributes: { "data-theme": "dark" } }] }).themes.length, 1);
});

test("paints text in an opacity group over the group's own background", () => {
  // Black at 60% over white is captured as #666. Gray text inside it is #808080 at 60% over white.
  const group = { opacity: 0.6, background: [0, 0, 0, 1] as const };
  const painted = measure([128, 128, 128, 1], [{ color: [102, 102, 102], count: 1 }], 1, group);
  assert.equal(painted && hex(painted.foreground), hex(over([128, 128, 128, 0.6], [255, 255, 255])));
  assert.equal(painted && hex(painted.background), "#666666");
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

test("applies group opacity once over a faded background, and asks for review over a faded gradient", (t) => {
  const result = run(t, page(`
    <div style="opacity: 0.6; background: #000; padding: 8px"><p id="group" style="margin: 0; color: #fff">White on a faded black panel</p></div>
    <div style="opacity: 0.6; background: linear-gradient(#000, #111); padding: 8px"><p id="gradient" style="margin: 0; color: #fff">White on a faded gradient panel</p></div>`),
  { autoStates: false });

  // The panel is captured as #666; the text inside it is painted at full white.
  const group = find(result.checks, { selector: "#group" })[0];
  assert.equal(group?.status, "passed");
  assert.ok(group?.ratio && group.ratio > 5.4 && group.ratio < 6, String(group?.ratio));
  const gradient = find(result.checks, { selector: "#gradient" })[0];
  assert.equal(gradient?.status, "review");
  assert.match(gradient?.detail ?? "", /Approximate because of opacity/);
});

test("fades icons and placeholders by every opacity that applies", (t) => {
  const icon = (id: string, style: string, paths: string) =>
    `<button id="${id}" aria-label="${id}" style="background: none; border: 0; ${style}">` +
    `<svg width="20" height="20" viewBox="0 0 20 20">${paths}</svg></button>`;
  const stroke = (opacity = 1) => `<path d="M4 4l12 12" stroke="#000" stroke-width="2" opacity="${opacity}"/>`;
  const result = run(t, page(`
    ${icon("faint", "opacity: 0.25", stroke())}
    ${icon("two", "", `${stroke()}${stroke(0.2)}`)}
    <input id="faded" placeholder="Faded placeholder">
    <input id="filled" placeholder="Filled placeholder">`,
  "#faded::placeholder { color: #595959; opacity: 0.4 } " +
  "#filled::placeholder { color: #fff; -webkit-text-fill-color: #595959; opacity: 1 }"), { autoStates: false });

  const faint = find(result.checks, { kind: "icon", selector: "#faint" })[0];
  assert.equal(faint?.status, "failed");
  assert.ok(faint?.ratio && faint.ratio < 2.5, String(faint?.ratio));
  // The same color at two opacities stays two paints, and the solid one is measured.
  assert.equal(find(result.checks, { kind: "icon", selector: "#two" })[0]?.status, "passed");
  const faded = find(result.checks, { kind: "placeholder", selector: "#faded" })[0];
  assert.equal(faded?.status, "failed");
  assert.ok(faded?.ratio && faded.ratio < 2.5, String(faded?.ratio));
  const filled = find(result.checks, { kind: "placeholder", selector: "#filled" })[0];
  assert.equal(filled?.status, "passed");
  assert.equal(filled?.foreground, "#595959");
});

test("labels field values by their name and never prints a password", (t) => {
  const secret = "hunter2-secret";
  const result = spawn(t, page(`
    <label for="pw">Password</label> <input id="pw" type="password" value="${secret}">
    <input id="email" aria-label="Email" value="person@example.com">
    <label>Notes <textarea id="notes">private notes</textarea></label>`), { autoStates: false });

  assert.equal(result.status, 0, result.stderr);
  const json = readFileSync(join(result.output, "color-audit.json"), "utf8");
  for (const value of [secret, "person@example.com", "private notes"]) {
    assert.ok(!json.includes(value) && !result.stdout.includes(value), value);
  }
  const report: Report = JSON.parse(json);
  assert.equal(find(report.checks, { kind: "value", selector: "#pw" })[0]?.label, "Password");
  assert.equal(find(report.checks, { kind: "value", selector: "#email" })[0]?.label, "Email");
  assert.equal(find(report.checks, { kind: "boundary", selector: "#notes" })[0]?.label, "Notes");
});

test("applies the AAA thresholds", (t) => {
  // #767676 on white is 4.54:1: enough for AA, not for AAA.
  const html = page('<p id="small" style="color: #767676">Small gray text</p>' +
    '<p id="large" style="color: #767676; font-size: 24px">Large gray text</p>');
  assert.equal(run(t, html, { autoStates: false }).status, 0);

  const result = run(t, html, { autoStates: false, level: "AAA" });
  assert.equal(result.status, 1);
  const small = find(result.checks, { selector: "#small" })[0];
  assert.equal(small?.status, "failed");
  assert.equal(small?.required, 7);
  const large = find(result.checks, { selector: "#large" })[0];
  assert.equal(large?.status, "passed");
  assert.equal(large?.required, 4.5);
});

test("exempts aria-disabled controls and the labels of disabled controls", (t) => {
  const result = run(t, page(`
    <button id="soft" aria-disabled="true" style="color: #ccc">Continue</button>
    <label id="name-label" for="name" style="color: #ccc">Name</label> <input id="name" disabled>`),
  { autoStates: false });

  assert.equal(result.status, 0);
  for (const selector of ["#soft", "#name-label"]) {
    assert.equal(find(result.checks, { selector })[0]?.status, "exempt", selector);
  }
  assert.match(find(result.checks, { selector: "#name-label" })[0]?.detail ?? "", /associated control is disabled/);
});

test("--strict fails an unmeasured check and text that was not reached", (t) => {
  const clipped = page('<p id="clip">Gradient text</p>',
    "#clip { display: inline-block; background: linear-gradient(90deg, #000, #333); " +
    "background-clip: text; -webkit-background-clip: text; color: transparent; }");
  const covered = page(`<div style="position: relative"><p id="under">Hidden under a panel</p>
    <div style="position: absolute; inset: 0; background: #fff"></div></div>`);

  const unmeasured = run(t, clipped, { autoStates: false });
  assert.equal(unmeasured.status, 0);
  assert.equal(find(unmeasured.checks, { selector: "#clip" })[0]?.status, "unmeasured");
  assert.equal(run(t, clipped, { autoStates: false }, ["--strict"]).status, 1);

  const notReached = run(t, covered, { autoStates: false });
  assert.equal(notReached.status, 0);
  assert.equal(notReached.coverage.notReachedCount, 1);
  assert.equal(run(t, covered, { autoStates: false }, ["--strict"]).status, 1);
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

test("explicit active preserves automatic hover and focus without repeating states", (t) => {
  const html = page('<button id="save">Save</button>',
    "button { color: black; background: white } button:hover { color: #eee }");
  const result = run(t, html, { states: [
    { selector: "#save", states: ["active"] },
    { selector: "button", states: ["active", "focus-visible"] },
  ] }, ["--strict"]);
  assert.equal(result.status, 1);
  assert.equal(find(result.checks, { context: "hover", status: "failed" }).length, 1);
  assert.equal(find(result.checks, { context: "active", kind: "text" }).length, 1);
  assert.equal(find(result.checks, { kind: "focus-indicator" }).length, 1);
  assert.deepEqual(result.coverage.stateTargets.flatMap((entry) => entry.states).sort(),
    ["active", "focus-visible", "hover"]);
});

test("strict mode requires a matching scope and measurements in each theme", (t) => {
  const html = page("<main>Hello</main>", ".dark main { display: none }");
  const missing = run(t, html, { scope: "#missing" }, ["--strict"]);
  assert.equal(missing.status, 1);
  assert.equal(missing.passed, false);
  assert.deepEqual(missing.coverage.scopeGaps, [{ theme: "light", scope: "#missing", reason: "scope-not-found" }]);
  const empty = run(t, html, { themes: [{ name: "day" }, { name: "night", htmlClass: "dark" }] }, ["--strict"]);
  assert.equal(empty.status, 1);
  assert.equal(empty.checks.length, 1);
  assert.deepEqual(empty.coverage.scopeGaps, [{ theme: "night", scope: "body", reason: "no-checks" }]);
});

test("reports each unresolved planned state in its own context", (t) => {
  const result = run(t, page("<main>Hello</main>"), {
    autoStates: false, states: [{ selector: "#missing", states: ["hover", "focus-visible", "active"] }],
  }, ["--strict"]);
  assert.equal(result.summary.unmeasured, 3);
  assert.deepEqual(find(result.checks, { status: "unmeasured" }).map(({ context, kind }) => [context, kind]), [
    ["hover", "text"], ["focus-visible", "focus-indicator"], ["active", "text"],
  ]);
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

test("rejects unknown plan keys, such as a misspelled field", () => {
  assert.throws(() => parseColorPlan({ theme: [{ name: "dark", colorScheme: "dark" }] }), /Unknown key "theme"/);
  assert.throws(() => parseColorPlan({ themes: [{ name: "dark", colorscheme: "dark" }] }), /Unknown key "colorscheme"/);
  assert.throws(() => parseColorPlan({ states: [{ selector: "#a", state: ["hover"] }] }), /Unknown key "state"/);
  assert.throws(() => parseColorPlan({ viewport: { width: 400, height: 800, scale: 2 } }), /Unknown key "scale"/);
});

test("hides text strokes for the background and measures outline text by its stroke", (t) => {
  const result = run(t, page(`
    <p id="stroked" style="font-size: 40px; color: #111; -webkit-text-stroke: 2px #111">Stroked</p>
    <p id="outline" style="font-size: 40px; color: transparent; -webkit-text-stroke: 2px #111">Outline</p>`),
  { autoStates: false });

  for (const selector of ["#stroked", "#outline"]) {
    const check = find(result.checks, { selector })[0];
    assert.equal(check?.status, "passed", JSON.stringify(check));
    assert.equal(check?.foreground, "#111111");
    assert.equal(check?.background, "#ffffff");
  }
});

test("keeps the SVG's own background when it hides an icon", (t) => {
  const result = run(t, page(`
    <button id="chip" aria-label="Add" style="background: #fff; border: 0; padding: 4px">
      <svg width="24" height="24" viewBox="0 0 24 24" style="display: block; background: #000">
        <path d="M4 12h16M12 4v16" fill="none" stroke="#fff" stroke-width="3"/></svg>
    </button>`), { autoStates: false });

  const icon = find(result.checks, { kind: "icon", selector: "#chip" })[0];
  assert.equal(icon?.status, "passed", JSON.stringify(icon));
  assert.equal(icon?.background, "#000000");
});

test("measures text in display: contents elements and slotted text with the slot's colors", (t) => {
  const result = run(t, page(`
    <p><span id="contents" style="display: contents; color: #bbb">Light text in a display contents span</span></p>
    <x-button id="save">Save changes</x-button>
    <template id="shadow"><style>button { background: #1d4ed8; color: #fff; border: 0; padding: 8px 16px; font: inherit; }</style>
      <button><slot></slot></button></template>
    <script>
      customElements.define("x-button", class extends HTMLElement {
        constructor() {
          super();
          this.attachShadow({ mode: "open" }).append(document.getElementById("shadow").content.cloneNode(true));
        }
      });
    </script>`), { autoStates: false });

  assert.equal(find(result.checks, { selector: "#contents" })[0]?.status, "failed");
  const slotted = result.checks.find(({ selector }) => selector.startsWith("#save"));
  assert.equal(slotted?.status, "passed", JSON.stringify(slotted));
  assert.equal(slotted?.foreground, "#ffffff");
  assert.equal(slotted?.background, "#1d4ed8");
});

test("keeps the contents of text areas out of state target labels", (t) => {
  const result = spawn(t, page(`<div id="region" tabindex="0">Notes <textarea aria-label="Notes">private notes</textarea></div>`), "-");

  const json = readFileSync(join(result.output, "color-audit.json"), "utf8");
  assert.ok(json.includes('"#region"'), "the region is a state target");
  assert.ok(!json.includes("private notes") && !result.stdout.includes("private notes"));
});

test("exempts the focus indicator of a disabled planned target", (t) => {
  const result = run(t, page('<button id="off" disabled style="color: #999">Disabled</button>'),
    { states: [{ selector: "#off", states: ["focus-visible", "hover"] }], autoStates: false }, ["--strict"]);

  assert.equal(result.status, 0, JSON.stringify(result.checks));
  assert.equal(find(result.checks, { selector: "#off", kind: "focus-indicator" })[0]?.status, "exempt");
});

test("measures text over an icon in a shadow root against the icon, on the page and in a later state", (t) => {
  // The white caption sits on the black shape of an icon-only button inside a shadow root.
  const result = run(t, page(`
    <div style="position: relative; width: 200px">
      <x-art><template shadowrootmode="open">
        <button aria-label="Play" style="display: block; background: none; border: 0; padding: 0">
          <svg width="200" height="60" viewBox="0 0 200 60" style="display: block"><rect width="200" height="60" fill="#000"/></svg>
        </button></template></x-art>
      <a id="caption" href="#" style="position: absolute; left: 20px; top: 16px; color: #fff; text-decoration: none">Watch</a>
    </div>`), { states: [{ selector: "#caption", states: ["hover"] }], autoStates: false });

  assert.equal(result.checks.find(({ kind }) => kind === "icon")?.status, "passed");
  for (const context of ["page", "hover"] as const) {
    const caption = find(result.checks, { selector: "#caption", context, kind: "text" })[0];
    assert.equal(caption?.status, "passed", `${context}: ${JSON.stringify(caption)}`);
    assert.equal(caption?.background, "#000000");
  }
});

test("measures a focus outline drawn inside the element against the element's own fill", (t) => {
  const result = run(t, page(`
    <button id="light-ring" class="inner">White ring</button>
    <button id="dark-ring" class="inner">Dark ring</button>`,
  ".inner { background: #111; color: #fff; border: 0; padding: 12px 20px; } " +
  ".inner:focus-visible { outline: 2px solid #fff; outline-offset: -4px; } " +
  "#dark-ring:focus-visible { outline-color: #333; }"),
  { states: ["#light-ring", "#dark-ring"].map((selector) => ({ selector, states: ["focus-visible"] })), autoStates: false });

  const light = find(result.checks, { selector: "#light-ring", kind: "focus-indicator" })[0];
  assert.equal(light?.status, "passed", JSON.stringify(light));
  assert.equal(light?.background, "#111111");
  const dark = find(result.checks, { selector: "#dark-ring", kind: "focus-indicator" })[0];
  assert.equal(dark?.status, "failed", JSON.stringify(dark));
  assert.equal(dark?.background, "#111111");
});

test("reports hover and active on a planned target outside the scope as unmeasured", (t) => {
  const result = run(t, page('<main><p>Inside the scope</p></main><button id="out">Outside</button>'),
    { scope: "main", states: [{ selector: "#out", states: ["hover", "active"] }], autoStates: false });

  const out = find(result.checks, { selector: "#out", status: "unmeasured" });
  assert.deepEqual(out.map(({ context }) => context).sort(), ["active", "hover"]);
  assert.ok(out.every(({ detail }) => /outside the scope/.test(detail ?? "")), JSON.stringify(out));
});

test("numbers same-tag elements at the top of a shadow root", (t) => {
  const result = run(t, page(`<x-card id="card"><template shadowrootmode="open">
    <p style="color: #111">First paragraph</p><p style="color: #aaa">Second paragraph</p></template></x-card>`),
  { states: [{ selector: "#card >> p:nth-of-type(2)", states: ["hover"] }], autoStates: false });

  const selectors = result.checks.filter(({ context }) => context === "page").map(({ selector }) => selector);
  assert.deepEqual(selectors, ["#card >> p:nth-of-type(1)", "#card >> p:nth-of-type(2)"]);
  // Playwright resolves the reported selector to the one paragraph it names.
  for (const context of ["page", "hover"] as const) {
    assert.equal(find(result.checks, { selector: "#card >> p:nth-of-type(2)", context })[0]?.status, "failed", context);
  }
});

test("stays silent on discovered controls with nothing to measure, and reports an empty planned target", (t) => {
  const html = page(`<label><input type="checkbox" id="remember"> Remember me</label> <input type="range" id="volume">
    <a id="logo" href="#"><img alt="logo" width="40" height="40" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></a>`);

  const discovered = run(t, html, "-", ["--strict"]);
  assert.equal(discovered.status, 0, JSON.stringify(discovered.checks.filter(({ status }) => status !== "passed")));
  assert.equal(find(discovered.checks, { context: "hover", status: "unmeasured" }).length, 0);

  const planned = run(t, html, { states: [{ selector: "#logo", states: ["hover"] }], autoStates: false });
  const empty = find(planned.checks, { selector: "#logo", context: "hover" })[0];
  assert.equal(empty?.status, "unmeasured", JSON.stringify(empty));
  assert.match(empty?.detail ?? "", /No text, field, or icon/);
});

test("exempts the focus indicator only of a disabled control that cannot take focus", (t) => {
  const result = run(t, page(`
    <button id="off" disabled>Disabled</button>
    <button id="soft" aria-disabled="true" style="background: #eee; color: #555; border: 0">Save</button>`,
  "#soft:focus-visible { outline: none; }"),
  { states: ["#off", "#soft"].map((selector) => ({ selector, states: ["focus-visible"] })), autoStates: false });

  assert.equal(find(result.checks, { selector: "#off", kind: "focus-indicator" })[0]?.status, "exempt");
  const soft = find(result.checks, { selector: "#soft", kind: "focus-indicator" })[0];
  assert.equal(soft?.status, "failed", JSON.stringify(soft));
});

test("measures text inside a display: contents wrapper with overflow: hidden", (t) => {
  const result = run(t, page(`<div style="display: contents; overflow: hidden">
    <p id="inner" style="color: #bbb">Light text in a wrapper with no box</p></div>`), { autoStates: false });

  assert.equal(find(result.checks, { selector: "#inner" })[0]?.status, "failed", JSON.stringify(result));
});

test("keeps currentColor icons painted under text", (t) => {
  const result = run(t, page(`
    <div style="position: relative; width: 200px">
      <button aria-label="Play" style="display: block; background: none; border: 0; padding: 0; color: #000">
        <svg width="200" height="60" viewBox="0 0 200 60" style="display: block"><rect width="200" height="60" fill="currentColor"/></svg>
      </button>
      <span id="caption" style="position: absolute; left: 20px; top: 16px; color: #fff">Watch</span>
    </div>`), { autoStates: false });

  const caption = find(result.checks, { selector: "#caption", kind: "text" })[0];
  assert.equal(caption?.status, "passed", JSON.stringify(caption));
  assert.equal(caption?.background, "#000000");
  assert.equal(result.checks.find(({ kind }) => kind === "icon")?.status, "passed");
});

test("preserves currentColor backgrounds when hiding text on the page and on hover", (t) => {
  const result = run(t, page('<button id="panel"><span>Caption</span></button>',
    "#panel { background: currentColor; color: black } #panel:hover { color: white } #panel span { color: #111 }"),
  { autoStates: false, states: [{ selector: "#panel", states: ["hover"] }] }, ["--strict"]);

  assert.equal(result.status, 1);
  const caption = find(result.checks, { context: "page", kind: "text" })[0];
  assert.equal(caption?.background, "#000000");
  assert.equal(caption?.ratio, 1.11);
  assert.equal(caption?.status, "failed");
  assert.equal(find(result.checks, { context: "hover", kind: "text" })[0]?.status, "passed");
});

test("only new or changed outlines and shadow layers can indicate focus", (t) => {
  const selectors = ["#shadow", "#outline", "#shift", "#good"];
  const result = run(t, page(selectors.map(id => `<button id="${id.slice(1)}">Save</button>`).join(" "), `
    button { background: white; color: black; margin: 16px; outline: none; box-shadow: 0 0 0 2px black }
    #shadow:focus-visible { outline: 2px solid white; outline-offset: 4px }
    #outline { outline: 2px solid black; outline-offset: 4px; box-shadow: none }
    #outline:focus-visible { box-shadow: 0 0 0 2px #eee }
    #shift:focus-visible { box-shadow: 0 0 0 1px #eee, 0 0 0 2px black }
    #good:focus-visible { outline: 2px solid navy; outline-offset: 4px }
  `), { autoStates: false, states: selectors.map(selector => ({ selector, states: ["focus-visible"] })) }, ["--strict"]);

  assert.equal(result.status, 1);
  const indicators = find(result.checks, { kind: "focus-indicator" });
  assert.deepEqual(indicators.map(check => check.status), ["failed", "failed", "failed", "passed"]);
  assert.equal(indicators[0]?.ratio, 1);
  assert.match(indicators[3]?.detail ?? "", /outline/);
});

test("outside and ignored focus checks cannot cover an empty scope, but in-scope focus can", (t) => {
  const result = run(t, page(`
    <main><button id="ignored">Skip</button><input id="inside" type="checkbox"></main>
    <button id="outside">Outside</button>`, `
    #inside { display: none } .populated #inside { display: inline-block }
    :focus-visible { outline: 3px solid black }
  `), {
    scope: "main", ignore: ["#ignored"], autoStates: true,
    states: ["#outside", "#ignored"].map(selector => ({ selector, states: ["focus-visible"] })),
    themes: [{ name: "empty" }, { name: "populated", htmlClass: "populated" }],
  }, ["--strict"]);

  assert.equal(result.status, 1);
  assert.deepEqual(result.coverage.scopeGaps, [{ theme: "empty", scope: "main", reason: "no-checks" }]);
  assert.equal(result.summary.passed, 5);
  assert.ok(result.checks.every(check => check.kind === "focus-indicator" && check.status === "passed"));
});

test("an SVG line is measured by its stroke even with an implicit black fill", (t) => {
  const result = run(t, page(`
    <button aria-label="Remove" style="background: white">
      <svg width="32" height="32"><line x1="4" y1="16" x2="28" y2="16" stroke="#eee" stroke-width="4"/></svg>
    </button>`), { autoStates: false }, ["--strict"]);

  assert.equal(result.status, 1);
  const icon = find(result.checks, { kind: "icon" })[0];
  assert.equal(icon?.foreground, "#eeeeee");
  assert.equal(icon?.ratio, 1.16);
  assert.equal(icon?.status, "failed");
});

test("field borders, rings and focus indicators reflect nested opacity", (t) => {
  const result = run(t, page(`
    <div style="opacity: .5"><input id="edge"><input id="ring"></div>
    <div style="opacity: .5; background: black"><input id="reverse"></div>`, `
    input { background: white; margin: 16px; opacity: .4; border: 3px solid black }
    #reverse { opacity: 1; background: black; border-color: white }
    #ring { border: none; box-shadow: 0 0 0 3px black }
    #edge:focus-visible { outline: 2px solid black; outline-offset: 2px }
  `), { autoStates: false, states: [{ selector: "#edge", states: ["focus-visible"] }] }, ["--strict"]);

  assert.equal(result.status, 1);
  const reverse = find(result.checks, { selector: "#reverse", kind: "boundary" })[0];
  assert.equal(reverse?.foreground, "#ffffff");
  assert.equal(reverse?.status, "passed");
  assert.equal(result.checks.length, 5);
  for (const check of result.checks.filter(check => check !== reverse)) {
    assert.equal(check.status, "failed");
    assert.ok(check.ratio && check.ratio > 1.5 && check.ratio < 1.7, JSON.stringify(check));
  }
});

test("placeholder size and weight set its threshold independently of the field", (t) => {
  const result = run(t, page('<input id="small" placeholder="Search"><input id="large" placeholder="Search">', `
    input { background: white; border: 2px solid black; font: 24px sans-serif }
    input::placeholder { font: 12px sans-serif; opacity: 1; color: #888 }
    #large { font-size: 12px }
    #large::placeholder { font: bold 19px sans-serif }
  `), { autoStates: false }, ["--strict"]);

  assert.equal(result.status, 1);
  const placeholders = find(result.checks, { kind: "placeholder" });
  assert.deepEqual(placeholders.map(({ fontSize, fontWeight, required, status }) =>
    [fontSize, fontWeight, required, status]), [[12, 400, 4.5, "failed"], [19, 700, 3, "passed"]]);
});
