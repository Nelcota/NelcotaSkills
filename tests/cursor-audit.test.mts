import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { renderControls } from "../nelcota-cursor-audit/examples/controls.mts";
import type { CursorPlan, PointResult } from "../nelcota-cursor-audit/scripts/audit.mts";
import { classifyInspection } from "../nelcota-cursor-audit/scripts/inspection.mts";
import type { PointerHit } from "../nelcota-cursor-audit/scripts/inspection.mts";

const skill = new URL("../nelcota-cursor-audit/", import.meta.url);
const script = fileURLToPath(new URL("scripts/audit.mts", skill));
const plan = new URL("examples/controls.json", skill);
const readPlan = (): CursorPlan => JSON.parse(readFileSync(plan, "utf8"));

type Coverage = {
  status: string;
  itemSamples: number;
  measuredSamples: number;
  matchedSamples: number;
  mismatchedSamples: number;
  observedSamples: number;
  unmeasuredSamples: number;
  declaredItems?: number;
  renderedSetItems?: number;
  unknownItemCount?: true;
};

test("classifies cursor samples without Playwright", () => {
  const point = { x: 10, y: 20 };
  const hit: PointerHit = {
    cursor: "pointer",
    target: { tag: "button", id: null },
    withinSelector: true,
    disabled: null,
  };
  const covered = { ...hit, withinSelector: false };
  const iframe = { ...hit, target: { tag: "iframe", id: null } };

  assert.equal(classifyInspection(null, point).reasonCode, "no-hit");
  assert.equal(classifyInspection(covered, point).reasonCode, "covered");
  assert.equal(classifyInspection(covered, point, "pointer", false).status, "match");
  assert.equal(classifyInspection(iframe, point).reasonCode, "iframe-content");
  assert.equal(classifyInspection(hit, point).status, "observed");
  assert.equal(classifyInspection(hit, point, "grab").status, "mismatch");
});

function runAudit(
  t: TestContext,
  value: (CursorPlan & { discovery?: unknown }) | "-",
  options: { html?: string; allowDrag?: boolean; discover?: boolean; strict?: boolean; hash?: string } = {},
) {
  const folder = mkdtempSync(join(tmpdir(), "nelcota-cursor-test-"));
  const planFile = join(folder, "plan.json");
  const exampleFile = join(folder, "controls.html");

  if (value !== "-") writeFileSync(planFile, JSON.stringify(value));
  writeFileSync(exampleFile, options.html ?? renderControls());

  t.after(() => {
    if (value !== "-") unlinkSync(planFile);
    unlinkSync(exampleFile);
    rmdirSync(folder);
  });
  const example = pathToFileURL(exampleFile);
  example.hash = options.hash ?? "";
  const flags = [
    ...(options.allowDrag ? ["--allow-drag"] : []),
    ...(options.discover ? ["--discover"] : []),
    ...(options.strict ? ["--strict"] : []),
  ];
  const result = spawnSync(process.execPath, [script, example.href, value === "-" ? "-" : planFile, ...flags], {
    encoding: "utf8",
    timeout: 30_000,
  });
  assert.ifError(result.error);
  assert.equal(result.stderr, "");
  const { checks, discovery, menus }: {
    checks: PointResult[];
    discovery?: { controls: number; truncated: boolean; plan: CursorPlan; coverage: Coverage };
    menus?: {
      selector: string;
      error?: string;
      coverage: Coverage;
      checks: PointResult[];
    }[];
  } = JSON.parse(result.stdout);
  return { code: result.status, checks, discovery, menus };
}

test("strict mode fails when the planned drag is skipped", (t) => {
  const result = runAudit(t, readPlan(), { strict: true });
  assert.equal(result.code, 1);
  assert.ok(result.checks.some(({ drag }) => drag?.status === "skipped"));
});

test("discovers action, icon, disabled control and static card samples without clicking", (t) => {
  const plan = {
    viewport: { width: 800, height: 600 },
    checks: [{ selector: "#clicks", expect: "default" }],
    discovery: { expect: { button: "pointer", surface: "default", disabled: "not-allowed" } },
  };
  const { code, checks, discovery } = runAudit(t, plan, {
    discover: true,
    html: `<!doctype html>
      <article style="width:360px;height:120px;cursor:default">
        <button id="details" style="cursor:pointer" onclick="document.querySelector('#clicks').style.cursor='wait'">
          <svg width="16" height="16" aria-hidden="true"><rect width="16" height="16"/></svg>Details
        </button>
      </article>
      <button id="disabled" disabled style="cursor:not-allowed">Unavailable</button>
      <p id="clicks" style="cursor:default">No click</p>`,
  });

  assert.equal(code, 0);
  assert.equal(discovery?.controls, 2);
  assert.equal(discovery.truncated, false);
  assert.ok(discovery.plan.checks.some(({ label }) => label?.endsWith("· icon")));
  assert.ok(checks.some(({ label, hover }) =>
    label.endsWith("· surrounding card") && hover?.cursor === "default"));
  assert.ok(checks.some(({ selector, hover }) =>
    selector === "#disabled" && hover?.disabled === "native" && hover.status === "match"));
  assert.equal(checks[0]?.hover?.cursor, "default");
});

test("measures the internal action, disabled button and handle without pressing or clicking", (t) => {
  const value = readPlan();
  value.checks.push({ selector: "#mouse-events", expect: "default" });
  const { code, checks } = runAudit(t, value);
  assert.equal(code, 0);
  assert.deepEqual(
    checks.map(({ hover }) => hover?.cursor),
    ["auto", "pointer", "not-allowed", "grab", "default"],
  );
  assert.equal(checks[1]?.hover?.target?.id, "details-label");
  assert.equal(checks[2]?.hover?.disabled, "native");
  assert.equal(checks[3]?.drag?.status, "skipped");
});

test("opens planned dropdowns and samples portaled menu and submenu items", (t) => {
  const html = `<!doctype html>
    <button id="trigger" aria-haspopup="menu" style="cursor:pointer"
      onclick="document.querySelector('#menu').hidden=false">Actions</button>
    <p id="activation" style="cursor:default">No item selected</p>
    <div id="menu" role="menu" hidden style="width:180px">
      <div id="heading" style="cursor:default">Actions</div>
      <div id="rename" role="menuitem" style="cursor:pointer"
        onclick="document.querySelector('#activation').style.cursor='wait'">Rename</div>
      <div id="unavailable" role="menuitemcheckbox" aria-checked="false" aria-disabled="true"
        style="cursor:not-allowed">Unavailable</div>
      <div id="export" role="menuitem" aria-haspopup="menu" style="cursor:pointer"
        onpointerenter="document.querySelector('#submenu').hidden=false">Export</div>
    </div>
    <div id="submenu" role="menu" hidden style="position:absolute;left:200px;top:100px;width:100px">
      <div id="pdf" role="menuitemradio" aria-checked="false" style="cursor:pointer">PDF</div>
    </div>
    <div role="listbox" aria-label="Format">
      <div id="option" role="option" style="cursor:pointer">Default format</div>
    </div>`;
  const open = [{ selector: "#trigger", action: "click" }] as const;
  const { code, checks, menus } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [{ selector: "#trigger", expect: "pointer" }],
    menus: [
      {
        selector: "#menu",
        open: [...open],
        checks: [
          { selector: "#heading", expect: "default" },
          { selector: "#activation", expect: "default" },
        ],
      },
      { selector: "#submenu", open: [...open, { selector: "#export", action: "hover" }], checks: [] },
    ],
    discovery: { expect: { button: "pointer", other: "pointer", disabled: "not-allowed" } },
  }, { html, discover: true });

  assert.equal(code, 0);
  assert.ok(checks.some(({ selector, hover }) => selector === "#option" && hover?.status === "match"));
  assert.ok(checks.every(({ selector }) => selector !== "#rename"));
  assert.equal(menus?.length, 2);
  assert.ok(menus[0]?.checks.some(({ selector, hover }) => selector === "#rename" && hover?.status === "match"));
  assert.ok(menus[0]?.checks.some(({ selector, hover }) =>
    selector === "#unavailable" && hover?.disabled === "aria" && hover.status === "match"));
  assert.ok(menus[1]?.checks.length);
  assert.ok(menus[1].checks.every(({ selector, hover }) => selector === "#pdf" && hover?.status === "match"));
});

test("measures rendered menu options below the scroll area and reports the underlying cursor on disabled items", (t) => {
  const { code, menus } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [],
    menus: [{ selector: "#menu", open: [{ selector: "#trigger", action: "click" }], checks: [] }],
    discovery: { expect: { other: "pointer", disabled: "default" } },
  }, { html: `<!doctype html>
    <button id="trigger" onclick="document.querySelector('#menu').hidden=false">Open</button>
    <div id="menu" role="listbox" hidden style="height:30px;overflow:auto;width:150px;cursor:pointer">
      <div id="first" role="option" style="height:30px">First</div>
      <div id="below" role="option" style="height:30px;cursor:wait">Below the fold</div>
      <div id="disabled" role="option" aria-disabled="true"
        style="height:30px;pointer-events:none;cursor:not-allowed">Disabled</div>
    </div>` });

  assert.equal(code, 1);
  assert.deepEqual(menus?.[0]?.coverage, {
    status: "sampled", measuredSamples: 9, itemSamples: 9,
    matchedSamples: 3, mismatchedSamples: 6, observedSamples: 0, unmeasuredSamples: 0,
  });
  assert.ok(menus?.[0]?.checks.some(({ selector, hover }) =>
    selector === "#below" && hover?.cursor === "wait" && hover.status === "mismatch"));
  assert.ok(menus?.[0]?.checks.some(({ selector, hover }) =>
    selector === "#disabled" && hover?.status === "mismatch" && hover.cursor === "pointer" &&
    hover.target?.id === "menu" && hover.disabled === "aria" &&
    hover.withinSelector === false && hover.disabledPointerPassThrough));
});

test("waits for both ARIA busy state and configured readiness before discovering menu items", (t) => {
  const html = `<!doctype html>
    <button id="busy-trigger" onclick="openMenu('busy')">Open ARIA busy menu</button>
    <button id="async-trigger" onclick="openMenu('async')">Open async menu</button>

    <div id="busy" role="menu" aria-busy="true" hidden>
      <div role="menuitem" style="cursor:pointer">First</div>
    </div>

    <div id="async" role="menu" hidden>
      <div role="menuitem" style="cursor:pointer">First</div>
    </div>

    <script>
      function openMenu(id) {
        const menu = document.getElementById(id);
        menu.hidden = false;
        setTimeout(() => {
          menu.insertAdjacentHTML("beforeend",
            '<div id="' + id + '-later" role="menuitem" style="cursor:wait">Loaded item</div>');
          if (id === "busy") menu.setAttribute("aria-busy", "false");
        }, 300);
      }
    </script>`;
  const { code, menus } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [],
    menus: [
      { selector: "#busy", open: [{ selector: "#busy-trigger", action: "click" }], checks: [] },
      { selector: "#async", ready: "#async-later", open: [{ selector: "#async-trigger", action: "click" }], checks: [] },
    ],
    discovery: { expect: { other: "pointer" } },
  }, { html });

  assert.equal(code, 1);
  for (const id of ["busy", "async"]) {
    const menu = menus?.find(({ selector }) => selector === `#${id}`);
    assert.equal(menu?.coverage.status, "sampled");
    assert.ok(menu?.checks.some(({ selector, hover }) =>
      selector === `#${id}-later` && hover?.status === "mismatch"));
  }
});

test("discovers menu items only when readiness and the busy state agree", (t) => {
  const { code, menus } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [],
    menus: [{ selector: "#menu", ready: "#ready", open: [{ selector: "#trigger", action: "click" }], checks: [] }],
  }, {
    html: `<!doctype html>
      <button id="trigger">Open menu</button>
      <div id="menu" role="menu" aria-busy="true" hidden>
        <span id="ready">Previous result</span><button id="stale" role="menuitem">Old item</button>
      </div>
      <script>
        document.querySelector("#trigger").onclick = () => {
          const menu = document.querySelector("#menu");
          menu.hidden = false;
          setTimeout(() => { document.querySelector("#ready").hidden = true; }, 300);
          setTimeout(() => { menu.setAttribute("aria-busy", "false"); }, 500);
          setTimeout(() => {
            menu.innerHTML = '<span id="ready">Updated</span><button id="fresh" role="menuitem">New item</button>';
          }, 900);
        };
      </script>`,
  });

  assert.equal(code, 0);
  assert.equal(menus?.[0]?.coverage.status, "sampled");
  assert.deepEqual([...new Set(menus?.[0]?.checks.map(({ selector }) => selector))], ["#fresh"]);
});

test("reports unmeasured and partial item coverage independently of static checks", (t) => {
  const { code, menus } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [],
    menus: [
      {
        selector: "#menu",
        open: [{ selector: "#trigger", action: "click" }],
        checks: [{ selector: "#outside", expect: "default" }],
      },
      {
        selector: "#menu",
        open: [{ selector: "#trigger", action: "click" }],
        itemSelector: ".custom",
        checks: [],
      },
    ],
    discovery: { maxControls: 1, expect: { other: "pointer" } },
  }, { html: `<!doctype html>
    <button id="trigger" onclick="document.querySelector('#menu').hidden=false">Open</button>
    <div id="menu" hidden>
      <div id="custom" class="custom" style="cursor:pointer">Custom action</div>
      <div class="custom" style="cursor:pointer">Another action</div>
    </div>
    <p id="outside" style="cursor:default">Outside</p>` });

  assert.equal(code, 1);
  assert.deepEqual(menus?.[0]?.coverage, {
    status: "unmeasured", measuredSamples: 0, itemSamples: 0,
    matchedSamples: 0, mismatchedSamples: 0, observedSamples: 0, unmeasuredSamples: 0,
  });
  assert.equal(menus?.[0]?.checks[0]?.hover?.status, "match");
  assert.deepEqual(menus?.[1]?.coverage, {
    status: "partial", measuredSamples: 3, itemSamples: 3,
    matchedSamples: 3, mismatchedSamples: 0, observedSamples: 0, unmeasuredSamples: 0,
  });
  assert.ok(menus?.[1]?.checks.every(({ selector, hover }) =>
    selector === "#custom" && hover?.status === "match"));
});

test("discovers controls and waits for menu readiness inside open shadow roots", (t) => {
  const { code, checks, discovery, menus } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [],
    menus: [{
      selector: "#shadow-menu",
      open: [{ selector: "#shadow-trigger", action: "click" }],
      ready: "#shadow-ready",
      checks: [],
    }],
    discovery: { expect: { button: "pointer" } },
  }, { discover: true, strict: true, html: `<!doctype html>
    <x-host id="host">
      <template shadowrootmode="open">
        <button id="shadow-trigger" style="cursor:pointer">Open</button>
        <x-inner><template shadowrootmode="open">
          <button style="cursor:pointer">Nested action</button>
        </template></x-inner>
        <div id="shadow-menu" role="menu" hidden>
          <span id="shadow-ready">Ready</span>
          <button id="shadow-item" role="menuitem" style="cursor:pointer">Action</button>
          <slot></slot>
        </div>
      </template>
      <button id="slotted" role="menuitem" style="cursor:pointer">Slotted action</button>
    </x-host>
    <script>
      const root = document.querySelector('#host').shadowRoot;
      root.querySelector('#shadow-trigger').onclick = () => root.querySelector('#shadow-menu').hidden = false;
    </script>` });

  assert.equal(code, 0);
  assert.equal(discovery?.controls, 2);
  assert.equal(discovery.coverage.matchedSamples, 6);
  assert.ok(checks.some(({ label, hover }) => label === "Nested action · center" && hover?.withinSelector));
  assert.equal(menus?.[0]?.coverage.matchedSamples, 6);
  assert.deepEqual([...new Set(menus?.[0]?.checks.map(({ selector }) => selector))].sort(),
    ["#shadow-item", "#slotted"]);
});

test("rejects invisible controls that still intercept the pointer", (t) => {
  const { code, checks, discovery } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [],
    discovery: { expect: { button: "pointer" } },
  }, { discover: true, html: `<!doctype html>
    <div style="opacity:0"><button id="invisible" style="cursor:pointer">Hidden</button></div>` });

  assert.equal(code, 1);
  assert.equal(discovery?.coverage.unmeasuredSamples, 3);
  assert.equal(discovery.coverage.status, "unmeasured");
  assert.ok(checks.every(({ hover }) => hover?.reasonCode === "invisible-target" &&
    hover.cursor === "pointer" && hover.withinSelector));
});

test("invalidates samples when hover replaces or repurposes a discovered menu item", (t) => {
  const { code, menus } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [],
    menus: [{ selector: "#menu", open: [{ selector: "#open", action: "click" }], checks: [] }],
    discovery: { expect: { button: "pointer" } },
  }, { html: `<!doctype html>
    <style>#menu { position:absolute; top:100px } #menu button { width:100px; cursor:pointer }</style>
    <button id="open" onclick="document.querySelector('#menu').hidden=false">Open</button>
    <div id="menu" role="menu" hidden>
      <button role="menuitem" onpointerenter="
        document.querySelector('#reused').textContent = 'Delta';
        this.replaceWith(Object.assign(document.createElement('button'), {textContent:'Gamma'}));
      ">Alpha</button>
      <button role="menuitem" id="reused">Beta</button>
    </div>` });

  assert.equal(code, 1);
  const menu = menus?.[0];
  assert.equal(menu?.coverage.status, "unmeasured");
  assert.equal(menu.coverage.unmeasuredSamples, 6);
  assert.equal(menu.coverage.matchedSamples, 0);
  assert.equal(menu.checks[0]?.hover?.reasonCode, "target-changed");
  assert.ok(menu.checks.every((check) =>
    (check.status === "unmeasured" ? check.reasonCode : check.hover.reasonCode) === "target-changed"));
});

test("attributes group items and inline submenu items to their own menu", (t) => {
  const open = [{ selector: "#open", action: "click" }, { selector: "#parent", action: "hover" }] as const;
  const { code, menus } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [],
    menus: ["#main", "#child"].map((selector) => ({ selector, open: [...open], checks: [] })),
  }, { html: `<!doctype html>
    <button id="open" onclick="document.querySelector('#main').hidden=false">Open</button>
    <div id="main" role="menu" hidden>
      <div role="group"><button id="parent" role="menuitem" onpointerenter="
        document.querySelector('#child').hidden=false
      ">Parent</button></div>
      <div id="child" hidden><button id="nested" role="menuitem">Nested</button></div>
    </div>` });

  assert.equal(code, 0);
  assert.deepEqual(menus?.map(({ coverage, checks }) =>
    [coverage.observedSamples, ...new Set(checks.map(({ selector }) => selector))]),
  [[3, "#parent"], [3, "#nested"]]);
});

test("menu sampling limits preserve the full rendered set count", (t) => {
  const { code, menus } = runAudit(t, {
    viewport: { width: 800, height: 600 }, checks: [],
    menus: [{ selector: "#list", open: [{ selector: "#open", action: "click" }], checks: [] }],
    discovery: { maxControls: 1 },
  }, { html: `<!doctype html>
    <button id="open" onclick="document.querySelector('#list').hidden = false">Open</button>
    <div id="list" role="listbox" hidden>
      <div role="option" aria-setsize="2" aria-posinset="1">First</div>
      <div role="option" aria-setsize="2" aria-posinset="2">Second</div>
    </div>` });
  assert.equal(code, 1);
  assert.partialDeepStrictEqual(menus?.[0], {
    controls: 1, truncated: true,
    coverage: { status: "partial", itemSamples: 3, declaredItems: 2, renderedSetItems: 2 },
  });
});

test("reports declared and unknown virtualized menu coverage even when each rendered point is measured", (t) => {
  const { code, menus } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [],
    menus: ["#known", "#unknown"].map((selector) => ({
      selector, open: [{ selector: "#open", action: "click" }], checks: [],
    })),
    discovery: { expect: { button: "pointer" } },
  }, { html: `<!doctype html>
    <button id="open" onclick="document.querySelectorAll('[hidden]').forEach(el => el.hidden=false)">Open</button>
    <div id="known" role="listbox" hidden>
      <div role="option" aria-setsize="50" aria-posinset="1">One</div>
      <div role="option" aria-setsize="50" aria-posinset="2">Two</div>
      <button role="option" aria-setsize="50" aria-posinset="3" style="cursor:default">Three</button>
    </div>
    <div id="unknown" role="listbox" hidden>
      <div role="option" aria-setsize="-1" aria-posinset="1">Option</div>
    </div>` });

  assert.equal(code, 1);
  assert.deepEqual(menus?.[0]?.coverage, {
    status: "partial", itemSamples: 9, measuredSamples: 9, matchedSamples: 0,
    mismatchedSamples: 3, observedSamples: 6, unmeasuredSamples: 0, declaredItems: 50, renderedSetItems: 3,
  });
  assert.equal(menus?.[1]?.coverage.status, "partial");
  assert.equal(menus?.[1]?.coverage.unknownItemCount, true);
});

test("strict discovery separately rejects an empty inventory when the manual check passes", (t) => {
  const plan = {
    viewport: { width: 800, height: 600 },
    checks: [{ selector: "#manual", expect: "default" }],
  };
  const html = '<!doctype html><p id="manual" style="cursor:default">Static surface</p>';
  const { code, checks, discovery } = runAudit(t, plan, { html, discover: true, strict: true });
  assert.equal(code, 1);
  assert.equal(checks[0]?.hover?.status, "match");
  assert.equal(discovery?.controls, 0);
  assert.equal(discovery.coverage.status, "unmeasured");
  assert.equal(runAudit(t, plan, { html, discover: true }).code, 0);
});

test("with explicit permission, measures the handle during and after dragging", (t) => {
  const { code, checks } = runAudit(t, readPlan(), { allowDrag: true });
  assert.equal(code, 0);
  const handle = checks.find(({ selector }) => selector === "#handle");
  assert.ok(handle?.hover && handle.drag?.status === "measured");
  const { hover, drag } = handle;
  assert.deepEqual(
    [hover.cursor, drag.during.cursor, drag.after.cursor],
    ["grab", "grabbing", "grab"],
  );
  assert.equal(drag.during.target?.id, "handle");
  assert.equal(drag.during.point.x - hover.point.x, 80);
});

test("reports a mismatch while still recording the remaining points", (t) => {
  const value = readPlan();
  const [title, action] = value.checks;
  assert.ok(title && action);
  title.expect = "pointer";
  delete action.expect;
  const { code, checks } = runAudit(t, value);
  assert.equal(code, 1);
  assert.equal(checks[0]?.hover?.status, "mismatch");
  assert.equal(checks[1]?.hover?.status, "observed");
  assert.equal(checks[3]?.hover?.status, "match");
});

test("measures the control inside nested open shadow roots", (t) => {
  const html = `<!doctype html>
    <x-panel style="display:inline-block" aria-disabled="true">
      <template shadowrootmode="open">
        <x-control style="display:inline-block">
          <template shadowrootmode="open">
            <button id="action" style="cursor:pointer">Open</button>
          </template>
        </x-control>
      </template>
    </x-panel>`;
  const { code, checks } = runAudit(
    t,
    {
      viewport: { width: 800, height: 600 },
      checks: [
        { selector: "#action", expect: "pointer" },
        { selector: "x-panel", expect: "pointer" },
      ],
    },
    { html },
  );
  assert.equal(code, 0);
  assert.deepEqual(
    checks.map(({ hover }) => [hover?.target?.id, hover?.withinSelector, hover?.disabled]),
    [
      ["action", true, "aria"],
      ["action", true, "aria"],
    ],
  );
});

test("distinguishes covered, offscreen and iframe samples", (t) => {
  const html = `<!doctype html>
    <button id="covered" style="position:fixed;top:12px;left:12px;width:100px;height:40px;cursor:pointer">Open</button>
    <div id="overlay" style="position:fixed;top:12px;left:12px;width:100px;height:40px"></div>
    <button id="wide" style="position:fixed;top:90px;left:0;width:1200px;height:40px">Continue</button>
    <iframe id="frame" title="Embedded controls" style="position:fixed;top:150px;left:12px"
      srcdoc="<button style='cursor: pointer'>Inside frame</button>"></iframe>
    <button id="reachable" style="position:fixed;top:340px;left:12px;cursor:pointer">Save</button>`;
  const { code, checks } = runAudit(
    t,
    {
      viewport: { width: 800, height: 600 },
      checks: [
        { selector: "#covered", expect: "pointer" },
        { selector: "#wide", at: [0.95, 0.5] },
        { selector: "#frame" },
        { selector: "#reachable", expect: "pointer" },
      ],
    },
    { html },
  );

  assert.equal(code, 1);
  assert.equal(checks[0]?.hover?.reasonCode, "covered");
  assert.equal(checks[0]?.hover?.target?.id, "overlay");
  const offscreen = checks[1];
  assert.ok(offscreen?.status === "unmeasured");
  assert.equal(offscreen.reasonCode, "outside-viewport");
  assert.ok(offscreen.point && offscreen.point.x > 800);
  assert.equal(checks[2]?.hover?.reasonCode, "iframe-content");
  assert.equal(checks[2]?.hover?.status, "unmeasured");
  assert.equal(checks[3]?.hover?.status, "match");
});

test("rejects a discovery placeholder plan without --discover as a usage error", () => {
  const result = spawnSync(process.execPath, [script, "about:blank", "-"], { encoding: "utf8", timeout: 30_000 });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /^usage: node audit\.mts/);
});

test("discovers with - as the plan and keeps selectors unique across shadow boundaries", (t) => {
  const { code, checks, discovery } = runAudit(t, "-", { discover: true, html: `<!doctype html>
    <div><x-host>
      <template shadowrootmode="open"><button style="cursor:pointer">Shadow</button><slot></slot></template>
      <button style="cursor:pointer">Light</button>
    </x-host></div>` });

  assert.equal(code, 0);
  assert.equal(discovery?.controls, 2);
  assert.equal(discovery.coverage.status, "sampled");
  assert.deepEqual(new Set(discovery.plan.checks.map(({ selector }) => selector.match(/>> nth=\d$/)?.[0])),
    new Set([">> nth=0", ">> nth=1"]));
  assert.ok(checks.every(({ source, hover }) => source === "discovered" && hover?.withinSelector));
});

test("discovers editable regions and additional ARIA widget roles", (t) => {
  const { checks } = runAudit(t, "-", { discover: true, html: `<!doctype html>
    <div contenteditable>Empty attribute</div>
    <div contenteditable="plaintext-only">Plain text</div>
    <div contenteditable="false">Read only</div>
    <div role="textbox">Text box</div>
    <div role="searchbox">Search box</div>
    <div role="radio" aria-checked="false">Radio</div>
    <div role="spinbutton">Spin button</div>
    <div role="treeitem">Tree item</div>
    <div role="gridcell">Grid cell</div>` });

  const names = new Set(checks.map(({ label }) => label.split(" · ")[0]));
  assert.deepEqual(names, new Set([
    "Empty attribute", "Plain text", "Text box", "Search box", "Radio", "Spin button", "Tree item", "Grid cell",
  ]));
});

test("samples disabled controls whose pointer events pass through in the initial viewport", (t) => {
  const { code, checks, discovery } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [],
    discovery: { expect: { disabled: "not-allowed", button: "pointer" } },
  }, { discover: true, html: `<!doctype html>
    <div id="surface" style="cursor:default">
      <button id="save" disabled style="pointer-events:none;cursor:not-allowed">Save</button>
      <button style="cursor:pointer">Continue</button>
    </div>` });

  assert.equal(code, 1);
  assert.equal(discovery?.controls, 2);
  assert.equal(discovery.coverage.mismatchedSamples, 3);
  assert.ok(checks.filter(({ selector }) => selector === "#save").every(({ hover }) =>
    hover?.status === "mismatch" && hover.cursor === "default" && hover.target?.id === "surface" &&
    hover.disabled === "native" && hover.disabledPointerPassThrough));
});

test("reports a missing or duplicated planned control instead of an empty point", (t) => {
  const { code, checks } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [{ selector: "#replaced", expect: "pointer" }, { selector: ".copied", expect: "pointer" }],
  }, { html: `<!doctype html>
    <button id="replaced" style="cursor:pointer"
      onpointerenter="this.replaceWith(Object.assign(document.createElement('span'), {textContent:'Done'}))">Go</button>
    <button class="copied" style="cursor:pointer" onpointerenter="this.after(this.cloneNode(true))">Copy</button>` });

  assert.equal(code, 1);
  assert.deepEqual(checks.map(({ source, hover }) => [source, hover?.reasonCode, hover?.selectorMatches]),
    [["planned", "target-missing", 0], ["planned", "selector-count", 2]]);
});

test("reads the destination cursor when the drag duplicates the selected element", (t) => {
  const { code, checks } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [{ selector: ".handle", expect: "grab", drag: { by: [100, 0], expectDuring: "grabbing" } }],
  }, { allowDrag: true, html: `<!doctype html>
    <style>
      .handle { position:absolute; left:50px; top:50px; width:60px; height:30px; cursor:grab; user-select:none }
      .handle.overlay { cursor:grabbing }
    </style>
    <div class="handle">Drag</div>
    <script>
      const handle = document.querySelector(".handle");
      let overlay;
      handle.addEventListener("pointerdown", (event) => {
        overlay = handle.cloneNode(true);
        overlay.classList.add("overlay");
        document.body.append(overlay);
        handle.setPointerCapture(event.pointerId);
      });
      handle.addEventListener("pointermove", (event) => {
        if (overlay) Object.assign(overlay.style, { left: event.clientX - 30 + "px", top: event.clientY - 15 + "px" });
      });
      handle.addEventListener("pointerup", () => overlay?.remove());
    </script>` });

  assert.equal(code, 0);
  const drag = checks[0]?.drag;
  assert.ok(drag?.status === "measured");
  assert.equal(drag.during.status, "match");
  assert.equal(drag.during.selectorMatches, 2);
});

test("marks the cursor during native drag and drop as unmeasured", (t) => {
  const { code, checks } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [{ selector: "#card", expect: "grab", drag: { by: [100, 0], expectDuring: "grabbing" } }],
  }, { allowDrag: true, html: `<!doctype html>
    <div id="card" draggable="true" style="width:80px;height:40px;cursor:grab">Card</div>` });

  assert.equal(code, 1);
  const drag = checks[0]?.drag;
  assert.ok(drag?.status === "measured");
  assert.equal(drag.during.reasonCode, "native-drag");
  assert.equal(drag.during.status, "unmeasured");
  assert.notEqual(drag.after.status, "unmeasured");
});

test("measures the menu inside a portal wrapper and reports readiness match counts", (t) => {
  const { code, menus } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    timeout: 1_000,
    checks: [],
    menus: [
      { selector: "#wrapper", open: [{ selector: "#open", action: "click" }], checks: [] },
      {
        selector: "#loaded-menu",
        ready: "#loaded-menu [data-state=loaded]",
        open: [{ selector: "#open", action: "click" }],
        checks: [],
      },
    ],
    discovery: { expect: { other: "pointer" } },
  }, { html: `<!doctype html>
    <button id="open" onclick="document.querySelectorAll('[hidden]').forEach((element) => element.hidden = false)">
      Open
    </button>
    <div id="wrapper" hidden>
      <div role="menu"><div id="portal-item" role="menuitem" style="cursor:pointer">Rename</div></div>
    </div>
    <div id="loaded-menu" role="menu" hidden>
      <div role="menuitem" data-state="loaded" style="cursor:pointer">First</div>
      <div role="menuitem" data-state="loaded" style="cursor:pointer">Second</div>
    </div>` });

  assert.equal(code, 1);
  assert.equal(menus?.[0]?.coverage.status, "sampled");
  assert.ok(menus[0].checks.every(({ selector, hover }) => selector === "#portal-item" && hover?.status === "match"));
  assert.match(menus[1]?.error ?? "", /selector matched 1, ready matched 2/);
});

test("measures every visible inner menu of a wrapper, even next to the wrapper's own controls", (t) => {
  const open = [{ selector: "#open", action: "click" }] as const;
  const { code, menus } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    timeout: 1_000,
    checks: [],
    menus: ["#search-popover", "#menus-popover", "#closed-popover"].map((selector) => ({
      selector, open: [...open], checks: [],
    })),
    discovery: { expect: { text: "text", other: "pointer" } },
  }, { html: `<!doctype html>
    <button id="open" onclick="document.querySelectorAll('.popover').forEach((element) => element.hidden = false)">
      Open
    </button>
    <div id="search-popover" class="popover" hidden>
      <input id="filter" aria-label="Filter" style="cursor:text">
      <div role="listbox"><div id="slow" role="option" style="cursor:wait">Slow option</div></div>
    </div>
    <div id="menus-popover" class="popover" hidden>
      <div role="listbox" hidden><div role="option">Cached option</div></div>
      <div role="menu"><div id="rename" role="menuitem" style="cursor:pointer">Rename</div></div>
      <div role="menu"><div id="pdf" role="menuitem" style="cursor:wait">Export PDF</div></div>
    </div>
    <div id="closed-popover" class="popover" hidden>
      <button id="close" style="cursor:pointer">Close</button>
      <div role="menu" hidden><div role="menuitem">Hidden item</div></div>
    </div>` });

  assert.equal(code, 1);
  const selectors = (index: number) => [...new Set(menus?.[index]?.checks.map(({ selector }) => selector))].sort();
  assert.deepEqual(selectors(0), ["#filter", "#slow"]);
  assert.equal(menus?.[0]?.coverage.mismatchedSamples, 3);
  assert.deepEqual(selectors(1), ["#pdf", "#rename"]);
  assert.equal(menus?.[1]?.coverage.status, "sampled");
  assert.equal(menus?.[1]?.coverage.mismatchedSamples, 3);
  assert.equal(menus?.[2]?.coverage.status, "partial");
  assert.match(menus?.[2]?.error ?? "", /1 menu or listbox containers inside #closed-popover were not visible/);
});

test("waits for an inner menu that appears after its wrapper", (t) => {
  const { menus } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    timeout: 2_000,
    checks: [],
    menus: [{ selector: "#late-popover", open: [{ selector: "#open", action: "click" }], checks: [] }],
    discovery: { expect: { other: "pointer" } },
  }, { html: `<!doctype html>
    <button id="open" onclick="
      document.querySelector('#late-popover').hidden = false;
      setTimeout(() => { document.querySelector('#late-menu').hidden = false; }, 250);
    ">Open</button>
    <div id="late-popover" hidden>
      <p>Actions</p>
      <div id="late-menu" role="menu" hidden><div id="late-item" role="menuitem" style="cursor:pointer">Rename</div></div>
    </div>` });

  assert.equal(menus?.[0]?.error, undefined);
  assert.equal(menus?.[0]?.coverage.status, "sampled");
  assert.ok(menus[0].checks.some(({ selector }) => selector === "#late-item"));
});

test("measures the cursor during a drag when the page cancels native drag on a link or image", (t) => {
  const { code, checks } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: ["#link", "#image"].map((selector) => ({
      selector, expect: "grab", drag: { by: [100, 0], expectDuring: "grabbing", expectAfter: "grab" },
    })),
  }, { allowDrag: true, html: `<!doctype html>
    <style>
      .handle { position:absolute; left:50px; display:block; width:80px; height:40px; cursor:grab; user-select:none }
      .handle[data-dragging] { cursor:grabbing }
    </style>
    <a id="link" class="handle" style="top:50px" href="#target">Link card</a>
    <img id="image" class="handle" style="top:150px" alt=""
      src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='40'/%3E">
    <script>
      for (const handle of document.querySelectorAll(".handle")) {
        handle.addEventListener("dragstart", (event) => event.preventDefault());
        handle.addEventListener("pointerdown", (event) => {
          handle.setPointerCapture(event.pointerId);
          handle.dataset.dragging = "";
        });
        handle.addEventListener("pointermove", (event) => {
          if (handle.hasPointerCapture(event.pointerId)) handle.style.left = event.clientX - 40 + "px";
        });
        handle.addEventListener("lostpointercapture", () => delete handle.dataset.dragging);
      }
    </script>` });

  assert.equal(code, 0);
  for (const check of checks) {
    assert.ok(check.drag?.status === "measured");
    assert.equal(check.drag.during.status, "match");
    assert.equal(check.drag.during.cursor, "grabbing");
  }
});

test("passes a native drag without a cursor expectation and reports drags that cannot start", (t) => {
  const { code, checks } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [{ selector: "#card", expect: "grab", drag: { by: [100, 0] } }],
  }, { allowDrag: true, html: `<!doctype html>
    <div id="card" draggable="true" style="width:80px;height:40px;cursor:grab">Card</div>` });

  assert.equal(code, 0);
  const drag = checks[0]?.drag;
  assert.ok(drag?.status === "measured");
  assert.equal(drag.during.reasonCode, "native-drag");

  const edge = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [{ selector: "#card", drag: { by: [2000, 0] } }],
  }, { allowDrag: true, html: `<!doctype html><div id="card" style="width:80px;height:40px">Card</div>` });
  assert.equal(edge.code, 1);
  assert.ok(edge.checks[0]?.drag?.status === "unmeasured");
  assert.equal(edge.checks[0].drag.reasonCode, "drag-end-outside-viewport");
});

test("keeps discovered samples when the hover adds a tooltip or changes the label", (t) => {
  const { code, checks, discovery } = runAudit(t, "-", { discover: true, html: `<!doctype html>
    <button id="save" style="cursor:pointer;position:relative"
      onpointerenter="if (!this.querySelector('span')) this.insertAdjacentHTML('beforeend',
        '<span role=tooltip style=position:absolute;top:30px>Save file</span>')"
      onpointerleave="this.querySelector('span')?.remove()">Save</button>
    <button id="copy" style="cursor:pointer" onpointerenter="this.ariaLabel = 'Copied'">Copy</button>` });

  assert.equal(code, 0);
  assert.equal(discovery?.coverage.status, "sampled");
  assert.equal(checks.length, 6);
  assert.ok(checks.every(({ hover }) => hover?.status === "observed" && hover.cursor === "pointer"));
});

test("keeps the surrounding card sample when the hover adds a tooltip inside the control", (t) => {
  const { code, checks, discovery } = runAudit(t, "-", { discover: true, html: `<!doctype html>
    <article style="width:360px;height:120px;cursor:default">
      <button id="save" style="cursor:pointer;position:relative"
        onpointerenter="if (!this.querySelector('span')) this.insertAdjacentHTML('beforeend',
          '<span role=tooltip style=position:absolute;top:30px>Save file</span>')"
        onpointerleave="this.querySelector('span')?.remove()">Save</button>
    </article>` });

  assert.equal(code, 0);
  assert.equal(discovery?.coverage.status, "sampled");
  assert.ok(checks.some(({ label, hover }) =>
    label.endsWith("· surrounding card") && hover?.status === "observed" && hover.cursor === "default"));
});

test("counts menu and readiness selectors with the same query that waits for them", (t) => {
  const { menus } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    timeout: 500,
    checks: [],
    menus: [{
      selector: "x-host #menu", ready: "x-host #ready", open: [{ selector: "#trigger", action: "click" }], checks: [],
    }],
  }, { html: `<!doctype html>
    <x-host id="host"><template shadowrootmode="open">
      <button id="trigger">Open</button>
      <div id="menu" role="menu" hidden><span id="ready">Ready</span><div role="menuitem">Item</div></div>
    </template></x-host>
    <script>
      const root = document.querySelector("#host").shadowRoot;
      root.querySelector("#trigger").onclick = () => root.querySelector("#menu").hidden = false;
    </script>` });

  assert.match(menus?.[0]?.error ?? "", /selector matched 0, ready matched 0/);
});

test("marks generated DOM-path selectors as unstable in the saved plan", (t) => {
  const { discovery } = runAudit(t, "-", { discover: true, html: `<!doctype html>
    <button id="stable" style="cursor:pointer">Stable</button>
    <div><x-host>
      <template shadowrootmode="open"><button style="cursor:pointer">Shadow</button><slot></slot></template>
      <button style="cursor:pointer">Light</button>
    </x-host></div>` });

  const checks = discovery?.plan.checks ?? [];
  assert.ok(checks.some(({ selector }) => selector === "#stable"));
  for (const { selector, unstableSelector } of checks) {
    assert.equal(unstableSelector, selector === "#stable" ? undefined : true);
    assert.ok(!selector.includes(":visible"));
  }
  assert.ok(checks.some(({ selector }) => selector.endsWith(">> nth=1")));
});

test("measures discovered samples before a planned drag changes the page", (t) => {
  const { code, checks, discovery } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [{ selector: "#handle", expect: "grab", drag: { by: [20, 0] } }],
  }, { discover: true, allowDrag: true, html: `<!doctype html>
    <ul id="list"><li><a href="#a">Alpha</a></li><li><a href="#b">Beta</a></li></ul>
    <div id="handle" style="cursor:grab;width:80px;height:30px">Drag</div>
    <script>handle.addEventListener("pointerup", () => list.append(list.firstElementChild));</script>` });

  assert.equal(code, 0);
  assert.equal(checks[0]?.drag?.status, "measured");
  assert.ok(discovery && discovery.coverage.itemSamples > 0);
  assert.equal(discovery.coverage.status, "sampled");
  assert.ok(checks.every(({ status, hover }) => status !== "unmeasured" && hover?.reasonCode !== "target-changed"));
});

test("waits for discovery.ready before discovering a client-rendered viewport", (t) => {
  const html = `<!doctype html><div id="app"></div>
    <script>addEventListener("load", () => setTimeout(() => {
      app.innerHTML = '<button id="save">Save</button><a href="#x">Link</a>';
    }, 300));</script>`;
  const plan = { viewport: { width: 800, height: 600 }, checks: [] };
  assert.equal(runAudit(t, plan, { html, discover: true }).discovery?.controls, 0);

  const { code, discovery } = runAudit(t, { ...plan, discovery: { ready: "#save" } }, { html, discover: true });
  assert.equal(code, 0);
  assert.equal(discovery?.controls, 2);
  assert.equal(discovery.coverage.status, "sampled");
});

test("fails initial-viewport discovery that hits its cap without --strict", (t) => {
  const { code, discovery } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [],
    discovery: { maxControls: 1 },
  }, { discover: true, html: "<!doctype html><button>One</button><button>Two</button>" });

  assert.equal(code, 1);
  assert.equal(discovery?.truncated, true);
  assert.equal(discovery.coverage.status, "partial");
});

function runRejected(t: TestContext, value: unknown, flags: string[] = []) {
  const folder = mkdtempSync(join(tmpdir(), "nelcota-cursor-test-"));
  const planFile = join(folder, "plan.json");
  writeFileSync(planFile, JSON.stringify(value));
  t.after(() => {
    unlinkSync(planFile);
    rmdirSync(folder);
  });
  const result = spawnSync(process.execPath, [script, "about:blank", planFile, ...flags], {
    encoding: "utf8",
    timeout: 30_000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 2);
  assert.equal(result.stdout, "");
  return result.stderr;
}

test("rejects unknown plan keys as a usage error naming the key and its place", (t) => {
  const check = { selector: "#save" };
  const menu = { selector: "#menu", open: [{ selector: "#trigger", action: "click" }] };
  const cases: [unknown, string][] = [
    [{ checks: [check], discover: { maxControls: 1 } }, 'Unknown key "discover" in the plan'],
    [{ checks: [check], viewport: { width: 800, height: 600, scale: 2 } }, 'Unknown key "scale" in viewport'],
    [{ checks: [{ selector: "#t", expected: "pointer" }] }, 'Unknown key "expected" in checks[0]'],
    [{ checks: [check, { selector: "#b", drag: { by: [5, 0], expect_during: "grabbing" } }] },
      'Unknown key "expect_during" in checks[1].drag'],
    [{ menus: [{ ...menu, Ready: "#loaded" }] }, 'Unknown key "Ready" in menus[0]'],
    [{ menus: [{ ...menu, open: [{ selector: "#trigger", action: "click", delay: 100 }] }] },
      'Unknown key "delay" in menus[0].open[0]'],
    [{ menus: [{ ...menu, checks: [{ selector: "#heading", Expect: "default" }] }] },
      'Unknown key "Expect" in menus[0].checks[0]'],
    [{ checks: [check], discovery: { max: 10 } }, 'Unknown key "max" in discovery'],
  ];
  for (const [value, message] of cases) assert.equal(runRejected(t, value).trim(), message);
});

test("rejects out-of-range sample offsets, timeouts, discovery caps and categories", (t) => {
  const check = { selector: "#save" };
  assert.match(runRejected(t, { checks: [{ ...check, at: [1, 0.5] }] }), /in check 1/);
  assert.match(runRejected(t, { checks: [check], timeout: 99 }), /timeout needs an integer from 100 to 60000/);
  assert.match(runRejected(t, { checks: [check], timeout: 60_001 }), /timeout needs an integer from 100 to 60000/);
  assert.match(runRejected(t, { checks: [check], discovery: { maxControls: 201 } }, ["--discover"]),
    /maxControls from 1 to 200/);
  assert.match(runRejected(t, { checks: [check], discovery: { expect: { card: "pointer" } } }, ["--discover"]),
    /discovery category "card"/);
  assert.match(runRejected(t, { checks: [], timeout: 500, discovery: { ready: "#never" } }, ["--discover"]),
    /^discovery\.ready #never did not match exactly one visible element/);
});

test("reads a plan saved with a UTF-8 byte order mark", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "nelcota-cursor-test-"));
  const planFile = join(folder, "plan.json");
  const exampleFile = join(folder, "controls.html");
  // Windows PowerShell 5.1 writes this mark with Set-Content -Encoding UTF8 and Out-File.
  writeFileSync(planFile, `﻿${JSON.stringify(readPlan())}`);
  writeFileSync(exampleFile, renderControls());
  t.after(() => {
    unlinkSync(planFile);
    unlinkSync(exampleFile);
    rmdirSync(folder);
  });
  const result = spawnSync(process.execPath, [script, pathToFileURL(exampleFile).href, planFile], {
    encoding: "utf8",
    timeout: 30_000,
  });
  assert.ifError(result.error);
  assert.equal(result.stderr, "");
  assert.equal(result.status, 0);
});

test("reloads the page for each menu when the URL has a fragment", (t) => {
  const menu = { selector: "#menu", open: [{ selector: "#trigger", action: "click" as const }], checks: [] };
  const { code, menus } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    timeout: 1_000,
    checks: [],
    menus: [menu, menu],
  }, { hash: "#/home", html: `<!doctype html>
    <button id="trigger" style="cursor:pointer" onclick="menu.hidden = !menu.hidden">Open</button>
    <div id="menu" role="menu" hidden><div role="menuitem" style="cursor:pointer">Item</div></div>` });

  assert.deepEqual(menus?.map(({ coverage, error }) => [coverage.status, error]), [
    ["sampled", undefined], ["sampled", undefined],
  ]);
  assert.equal(code, 0);
});

test("does not sample a card surface on a control's open shadow root content", (t) => {
  const { code, checks } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [],
    discovery: { expect: { button: "pointer", surface: "default" } },
  }, { discover: true, html: `<!doctype html>
    <article style="width:400px;height:120px;cursor:default;display:flex;align-items:center;justify-content:center">
      <x-button role="button" aria-label="Open" style="cursor:pointer;display:block">
        <template shadowrootmode="open"><span style="display:block;width:200px;height:100px">Open</span></template>
      </x-button>
    </article>` });

  const card = checks.find(({ label }) => label.endsWith("· surrounding card"));
  assert.equal(card?.hover?.cursor, "default");
  assert.equal(code, 0);
});

test("measures a row action that the hover fades in instead of reporting it invisible", (t) => {
  const { code, checks, discovery } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [{ selector: "#row-two .action", expect: "pointer" }],
    discovery: { expect: { button: "pointer", surface: "default" } },
  }, { discover: true, html: `<!doctype html>
    <style>
      li { width: 400px; height: 40px; cursor: default }
      li .action { opacity: 0; transition: opacity 0.3s; cursor: pointer }
      li:hover .action { opacity: 1 }
    </style>
    <ul><li>Row one <button class="action">Edit</button></li>
      <li id="row-two">Row two <button class="action">Edit</button></li></ul>` });

  assert.equal(discovery?.coverage.status, "sampled");
  assert.ok(checks.every(({ hover }) => hover?.status === "match"));
  assert.equal(code, 0);
});

test("does not wait on unrelated animations before reporting an invisible control", (t) => {
  const started = performance.now();
  const { checks } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [{ selector: "#a", expect: "pointer" }, { selector: "#b", expect: "pointer" },
      { selector: "#c", expect: "pointer" }],
  }, { html: `<!doctype html>
    <style>
      @keyframes shade { from { background-color: white } to { background-color: #eee } }
      main { animation: shade 30s 1 }
      label { position: relative; display: inline-block; width: 120px; height: 40px; cursor: pointer }
      label input { position: absolute; inset: 0; opacity: 0; cursor: pointer }
    </style>
    <main>
      <label>Upload A<input type="file" id="a"></label>
      <label>Upload B<input type="file" id="b"></label>
      <label>Upload C<input type="file" id="c"></label>
    </main>` });
  const elapsed = performance.now() - started;

  assert.equal(checks.length, 3);
  assert.ok(checks.every(({ hover }) => hover?.reasonCode === "invisible-target"));
  assert.ok(elapsed < 5_000, `took ${Math.round(elapsed)} ms`);
});

test("caps the fade-in wait for each control across all of its samples", (t) => {
  const started = performance.now();
  const { checks } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [1, 2, 3, 4, 5].map(() => ({ selector: "#hidden", expect: "pointer" })),
  }, { html: `<!doctype html>
    <style>
      @keyframes stay-hidden { from { opacity: 0 } to { opacity: 0 } }
      #hidden { width: 200px; height: 80px; cursor: pointer; opacity: 0; animation: stay-hidden 30s 1 }
    </style>
    <button id="hidden">Hidden</button>` });
  const elapsed = performance.now() - started;

  assert.equal(checks.length, 5);
  assert.ok(checks.every(({ hover }) => hover?.reasonCode === "invisible-target"));
  assert.ok(elapsed < 6_000, `took ${Math.round(elapsed)} ms`);
});

test("treats controls in a disabled fieldset's first legend and non-form controls inside it as enabled", (t) => {
  const { checks } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [],
    discovery: { expect: { button: "pointer", link: "pointer", disabled: "not-allowed" } },
  }, { discover: true, html: `<!doctype html>
    <fieldset disabled>
      <legend><button id="toggle" style="cursor:pointer">Toggle</button></legend>
      <button id="save" style="cursor:not-allowed">Save</button>
      <a id="help" href="#help" style="cursor:pointer">Help</a>
    </fieldset>
    <div aria-disabled="true"><button id="aria" style="cursor:not-allowed">Aria</button></div>` });

  const samples = (selector: string) => checks.filter((check) => check.selector === selector);
  for (const selector of ["#toggle", "#help"]) {
    assert.ok(samples(selector).length);
    assert.ok(samples(selector).every(({ hover }) =>
      hover?.expected === "pointer" && hover.status === "match" && hover.disabled === null), selector);
  }
  assert.ok(samples("#save").every(({ hover }) => hover?.expected === "not-allowed" && hover.disabled === "native"));
  assert.ok(samples("#aria").every(({ hover }) => hover?.expected === "not-allowed" && hover.disabled === "aria"));
});

test("samples the card around a control rendered inside an open shadow root", (t) => {
  const { checks } = runAudit(t, "-", { discover: true, html: `<!doctype html>
    <article style="width:360px;height:120px;cursor:default">
      <x-actions><template shadowrootmode="open"><button style="cursor:pointer">Save</button></template></x-actions>
    </article>` });

  assert.ok(checks.some(({ label, hover }) =>
    label.endsWith("· surrounding card") && hover?.status === "observed" && hover.cursor === "default"));
});

test("counts rendered set positions per listbox when several declare the same size", (t) => {
  const { menus } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [],
    menus: [{ selector: "#portal", open: [{ selector: "#open", action: "click" }], checks: [] }],
  }, { html: `<!doctype html>
    <button id="open" onclick="portal.hidden = false">Open</button>
    <div id="portal" hidden>
      <div role="listbox">
        <div role="option" aria-setsize="2" aria-posinset="1">A one</div>
        <div role="option" aria-setsize="2" aria-posinset="2">A two</div>
      </div>
      <div role="listbox"><div role="option" aria-setsize="2" aria-posinset="2">B two</div></div>
    </div>` });

  const coverage = menus?.[0]?.coverage;
  assert.equal(coverage?.status, "partial");
  assert.equal(coverage.declaredItems, 4);
  assert.equal(coverage.renderedSetItems, 3);
});

test("treats groups in one listbox that declare the same list-wide size as one set", (t) => {
  const { menus } = runAudit(t, {
    viewport: { width: 800, height: 600 },
    checks: [],
    menus: [{ selector: "#portal", open: [{ selector: "#open", action: "click" }], checks: [] }],
  }, { html: `<!doctype html>
    <button id="open" onclick="portal.hidden = false">Open</button>
    <div id="portal" hidden>
      <div role="listbox">
        <div role="group">
          <div role="option" aria-setsize="4" aria-posinset="1">A one</div>
          <div role="option" aria-setsize="4" aria-posinset="2">A two</div>
        </div>
        <div role="group">
          <div role="option" aria-setsize="4" aria-posinset="3">B one</div>
          <div role="option" aria-setsize="4" aria-posinset="4">B two</div>
        </div>
      </div>
    </div>` });

  const coverage = menus?.[0]?.coverage;
  assert.equal(coverage?.declaredItems, 4);
  assert.equal(coverage.renderedSetItems, 4);
  assert.equal(coverage.status, "sampled");
});

test("names a discovered control by the text in its open shadow root", (t) => {
  const { checks } = runAudit(t, "-", { discover: true, html: `<!doctype html>
    <x-button role="button" style="display:inline-block;cursor:pointer">
      <template shadowrootmode="open"><span>Shadow</span> <slot></slot></template>
      <b>save</b>
    </x-button>` });

  assert.ok(checks.length);
  assert.ok(checks.every(({ label }) => label.startsWith("Shadow save · ")), checks[0]?.label);
});
