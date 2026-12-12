import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { RequestListener } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { chromium } from "playwright";
import { writeSite } from "../nelcota-screen-sheet/examples/site.mts";
import { generatedRoutes } from "../nelcota-screen-sheet/scripts/generated-routes.mts";
import { screenUrl } from "../nelcota-screen-sheet/scripts/discovery.mts";
import { parsePlan, screenSlug } from "../nelcota-screen-sheet/scripts/plan.mts";
import { createRouteMatcher } from "../nelcota-screen-sheet/scripts/route-patterns.mts";
import { createRuntimeRouteInference } from "../nelcota-screen-sheet/scripts/runtime-route-inference.mts";
import { prepareScreens, readDiscoverySources } from "../nelcota-screen-sheet/scripts/screen-queue.mts";
import type { SheetPlan, SheetReport } from "../nelcota-screen-sheet/scripts/sheet.mts";
import { sourceRoutes } from "../nelcota-screen-sheet/scripts/source-routes.mts";

const skill = new URL("../nelcota-screen-sheet/", import.meta.url);
const script = fileURLToPath(new URL("scripts/sheet.mts", skill));
const readPlan = (): SheetPlan & { screens: NonNullable<SheetPlan["screens"]> } =>
  JSON.parse(readFileSync(new URL("examples/site.json", skill), "utf8"));
const execFileAsync = promisify(execFile);

function writeProject(t: TestContext, framework: string, files: string[]) {
  const folder = mkdtempSync(join(tmpdir(), "nelcota-sheet-project-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));

  const manifest = { devDependencies: { [framework]: "*" } };
  writeFileSync(join(folder, "package.json"), JSON.stringify(manifest));
  for (const file of files) {
    const path = join(folder, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, "");
  }
  return folder;
}

function runSheet(t: TestContext, plan: SheetPlan, ...options: string[]) {
  const folder = mkdtempSync(join(tmpdir(), "nelcota-sheet-test-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));

  writeSite(folder);
  const planFile = join(folder, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan));
  const base = pathToFileURL(`${folder}/`).href;
  const result = spawnSync(
    process.execPath,
    [script, base, planFile, join(folder, "out"), ...options],
    {
      encoding: "utf8",
      timeout: 60_000,
    },
  );
  assert.ifError(result.error);
  return { code: result.status, stderr: result.stderr, stdout: result.stdout };
}

function parseReport(stdout: string): SheetReport {
  return JSON.parse(stdout);
}

async function runHttpFixture(
  t: TestContext,
  listener: RequestListener,
  entry: string,
  plan: SheetPlan,
  ...flags: string[]
) {
  const folder = mkdtempSync(join(tmpdir(), "nelcota-sheet-http-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const server = createServer(listener);
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  t.after(() => new Promise<void>((done) => server.close(() => done())));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const origin = `http://127.0.0.1:${address.port}`;
  const planFile = join(folder, "plan.json");
  writeFileSync(planFile, JSON.stringify({ viewports: { desktop: [800, 600] }, ...plan }));
  const result = await execFileAsync(process.execPath, [script, origin + entry, planFile, folder, ...flags],
    { timeout: 35_000 }).then(({ stdout, stderr }) => ({ stdout, stderr, code: 0 }), (error: unknown) => {
      if (error instanceof Error && "stdout" in error && typeof error.stdout === "string" && error.stdout &&
          "stderr" in error && "code" in error) {
        return { stdout: error.stdout, stderr: error.stderr, code: error.code };
      }
      throw error;
    });
  assert.equal(result.stderr, "");
  const report = parseReport(result.stdout);
  const coverage = JSON.parse(readFileSync(report.coverage, "utf8"));
  return { code: result.code, report, coverage };
}

test("repeated discovery reports retain one runtime limit warning and independent route coverage", async (t) => {
  const project = writeProject(t, "next", ["app/items/[id]/page.tsx"]);
  const server = createServer((request, response) => {
    if (request.url === "/.well-known/screen-sheet.json") {
      response.writeHead(200, { "Content-Type": "application/json" }).end(" ".repeat(2_000_001));
    } else {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  t.after(() => new Promise<void>((done) => server.close(() => done())));
  const address = server.address();
  assert.ok(address && typeof address === "object");

  const base = new URL(`http://127.0.0.1:${address.port}`);
  const plan = parsePlan({});
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());
  const sources = readDiscoverySources(plan, base, { path: project, explicitlySet: true });
  const { report } = await prepareScreens(browser, plan, base, sources);
  assert.ok(report);

  const first = report([]);
  assert.deepEqual(report([]), first);
  assert.equal(first.warnings.length, 1);
  assert.match(first.warnings.join(), /Runtime discovery skipped JSON responses/);

  const url = new URL("/items/example", base).href;
  const resolved = report([{
    screen: "Item", viewport: "desktop", url, file: "item.png", status: "ok", httpStatus: 200, issues: [],
  }]);
  assert.deepEqual(resolved.source?.unresolved, []);
  assert.deepEqual(first.source?.unresolved, ["/items/[id]"]);
});

test("discovers source, build, sitemap and indexed routes within the application's prefix", async (t) => {
  const project = writeProject(t, "next", ["app/settings/page.tsx", "app/products/[slug]/page.tsx"]);
  mkdirSync(join(project, ".next"));
  writeFileSync(join(project, ".next/prerender-manifest.json"), JSON.stringify({
    routes: { "/products/from-build": { srcRoute: "/products/[slug]" } },
  }));
  const { code, report, coverage } = await runHttpFixture(t, (request, response) => {
    switch (request.url) {
      case "/app/sitemap.xml":
        response.writeHead(200, { "Content-Type": "application/xml" }).end(
          "<urlset><url><loc>/app/help</loc></url><url><loc>/settings</loc></url></urlset>");
        return;
      case "/app/.well-known/screen-sheet.json":
        response.writeHead(200, { "Content-Type": "application/json" }).end(
          JSON.stringify({ urls: ["/app/products/from-index", "/products/wrong-app"] }));
        return;
      case "/app/":
        response.writeHead(200, { "Content-Type": "text/html" }).end(
          '<a href="/app/help">Help</a><a href="/app-other/private">Other application</a>');
        return;
      default:
        response.writeHead(200, { "Content-Type": "text/html" }).end("<!doctype html><p>Page</p>");
    }
  }, "/app/", {}, "--project-root", project, "--require-coverage");

  assert.equal(code, 0);
  assert.equal(coverage.complete, true);
  assert.deepEqual(report.shots.map(({ url }) => new URL(url).pathname).sort(),
    ["/app/", "/app/help", "/app/products/from-build", "/app/products/from-index", "/app/settings"]);
  assert.equal(report.discovery?.source?.runtime, 1);
});

test("deduplicates tracking variants and retains meaningful query parameters", async (t) => {
  const { code, report, coverage } = await runHttpFixture(t, (request, response) => {
    if (request.url === "/sitemap.xml") {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "Content-Type": "text/html" }).end(request.url === "/" ? `
      <a href="/products?page=2&amp;utm_source=a&amp;campaign=one">A</a>
      <a href="/products?page=2&amp;utm_source=b&amp;campaign=two">B</a>
      <a href="/products?page=3">C</a>
      <a href="/help">Help</a>` : "<p>Page</p>");
  }, "/", { maxDiscoveredScreens: 4, ignoreQueryParams: ["utm_*", "campaign"] }, "--require-coverage");

  assert.equal(code, 0);
  assert.equal(coverage.limitReached, false);
  assert.deepEqual(report.shots.map(({ url }) => {
    const { pathname, search } = new URL(url);
    return pathname + search;
  }), ["/", "/products?page=2", "/products?page=3", "/help"]);
});

test("validates text and attributes or waits for a loading indicator to disappear", async (t) => {
  const { code, report, coverage } = await runHttpFixture(t, (_request, response) => {
    response.writeHead(200, { "Content-Type": "text/html" }).end(`<!doctype html>
      <button id="start">Start</button>

      <span id="state" data-phase="idle">Idle</span>
      <span id="spinner" hidden>Loading indicator</span>

      <script>
        document.querySelector("#start").onclick = () => {
          const state = document.querySelector("#state");
          const spinner = document.querySelector("#spinner");
          state.textContent = "Loading";
          spinner.hidden = false;
          setTimeout(() => {
            state.textContent = "Not Ready";
            state.dataset.phase = "done";
          }, 600);
          setTimeout(() => {
            state.textContent = "Ready";
            spinner.hidden = true;
            history.pushState({}, "", "/done");
          }, 900);
        };
      </script>`);
  }, "/", { screens: [
    { label: "Ready", path: "/", click: "#start", expectPath: "/done",
      waitFor: { selector: "#state", text: "Ready", attribute: { name: "data-phase", value: "done" } } },
    { label: "Spinner gone", path: "/", click: "#start", expectPath: "/done",
      waitFor: { selector: "#spinner", state: "hidden" } },
  ] }, "--allow-actions", "--require-coverage");

  assert.equal(code, 0);
  assert.equal(coverage.complete, true);
  assert.deepEqual(report.shots.map(({ finalUrl }) => new URL(finalUrl ?? "").pathname), ["/done", "/done"]);
});

test("keeps screenshot evidence for unexpected HTTP status and post-click destinations", async (t) => {
  const { code, report, coverage } = await runHttpFixture(t, (request, response) => {
    if (request.url === "/missing") {
      response.writeHead(404, { "Content-Type": "text/html" }).end("<h1>Missing</h1>");
      return;
    }
    response.writeHead(200, { "Content-Type": "text/html" }).end(
      '<a id="open" href="/login">Sign in</a>');
  }, "/", { screens: [
    { label: "Product", path: "/missing", expectStatus: 200 },
    { label: "Expected error", path: "/missing", expectStatus: 404 },
    { label: "Different destination", path: "/", click: "#open", expectPath: "/product", waitFor: "#product" },
  ] }, "--allow-actions", "--require-coverage");

  assert.equal(code, 1);
  assert.equal(coverage.complete, false);
  assert.deepEqual([coverage.captured, coverage.missing], [1, 2]);
  assert.ok(report.shots.every(({ file }) => file && existsSync(file)));
  assert.deepEqual(coverage.screens[0].reasons, ["HTTP 404, expected 200"]);
  assert.equal(coverage.screens[0].expectedHttpStatus, 200);
  assert.equal(coverage.screens[0].httpStatus, 404);
  assert.match(coverage.screens[2].finalUrl, /\/login$/);
  assert.match(coverage.screens[2].reasons[0], /Unexpected destination/);
});

test("captures every screen at every size and flags overflow only where it happens", (t) => {
  const { code, stderr, stdout } = runSheet(t, readPlan(), "--allow-actions");
  assert.equal(stderr, "");
  assert.equal(code, 1);
  const { shots, sheets } = parseReport(stdout);
  assert.equal(shots.length, 9);
  assert.equal(sheets.length, 1);
  assert.ok(sheets.every((sheet) => existsSync(sheet)));
  assert.ok(shots.every(({ file }) => file !== null && existsSync(file)));
  const flagged = shots
    .filter(({ status }) => status === "issues")
    .map(({ screen, viewport }) => `${screen}/${viewport}`);
  assert.deepEqual(flagged, ["Plans/mobile"]);
  const plans = shots.find(({ screen, viewport }) => screen === "Plans" && viewport === "mobile");
  assert.ok(plans?.overflow && plans.overflow.scrollWidth > plans.overflow.width);
  assert.ok(plans.overflow.offenders.length > 0);
});

test("skips screens that click unless actions are allowed", (t) => {
  const plan = readPlan();
  plan.screens = plan.screens.filter(({ label }) => label !== "Plans");
  const { code, stdout } = runSheet(t, plan);
  assert.equal(code, 0);
  const statuses = parseReport(stdout).shots.map(({ screen, status }) => `${screen}:${status}`);
  assert.deepEqual(statuses, [
    "Home:ok",
    "Home:ok",
    "Home:ok",
    "Sign in with error:skipped",
    "Sign in with error:skipped",
    "Sign in with error:skipped",
  ]);
});

test("writes coverage and optionally fails on a missing required state", (t) => {
  const { code, stdout } = runSheet(t, {
    screens: [
      { label: "Home", path: "index.html" },
      { label: "Error state", path: "index.html", click: "button" },
    ],
    viewports: { desktop: [800, 600] },
  }, "--require-coverage");

  assert.equal(code, 1);
  const { coverage } = parseReport(stdout);
  const manifest = JSON.parse(readFileSync(coverage, "utf8"));

  assert.equal(manifest.complete, false);
  assert.equal(manifest.captured, 1);
  assert.equal(manifest.missing, 1);
  assert.deepEqual(manifest.screens.map(({ origins }: { origins: string[] }) => origins), [["plan"], ["plan"]]);
  assert.deepEqual(manifest.screens[1].reasons, ["Clicking button needs --allow-actions"]);
});

test("counts a redirected capture only when its destination is expected", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "nelcota-sheet-redirect-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const server = createServer((request, response) => {
    if (request.url === "/private") {
      response.writeHead(302, { Location: "/login" }).end();
      return;
    }
    response.writeHead(200, { "Content-Type": "text/html" }).end("<!doctype html><h1>Sign in</h1>");
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  t.after(() => new Promise<void>((done) => server.close(() => done())));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const origin = `http://127.0.0.1:${address.port}`;
  const plan = join(folder, "plan.json");
  writeFileSync(plan, JSON.stringify({
    screens: [
      { label: "Private page", path: "/private", waitFor: "#private-content" },
      { label: "Sign-in required", path: "/private", expectPath: "/login" },
    ],
    viewports: { desktop: [800, 600] },
  }));

  const { stdout } = await execFileAsync(process.execPath, [
    script, origin, plan, join(folder, "out"), "--require-coverage",
  ]).catch((error: { code: unknown; stdout: string; stderr: string }) => {
    assert.equal(error.code, 1);
    assert.equal(error.stderr, "");
    return { stdout: error.stdout };
  });
  const { shots, coverage } = parseReport(stdout);
  const [unexpected, expected] = shots;
  assert.equal(unexpected?.status, "issues");
  assert.equal(unexpected.expectedUrl, origin + "/private");
  assert.equal(unexpected.finalUrl, origin + "/login");
  assert.ok(unexpected.file && existsSync(unexpected.file));
  assert.equal(expected?.status, "ok");
  assert.equal(expected.finalUrl, origin + "/login");
  const manifest = JSON.parse(readFileSync(coverage, "utf8"));
  assert.deepEqual([manifest.complete, manifest.missing, manifest.captured], [false, 1, 1]);
  assert.match(manifest.screens[0].reasons[0], /Unexpected destination/);
});

test("reports the document status after a planned click navigates", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "nelcota-sheet-action-response-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const server = createServer((request, response) => {
    response.setHeader("Content-Type", "text/html");
    if (request.url === "/missing") {
      response.writeHead(404).end("<!doctype html><h1>Not found</h1>");
      return;
    }
    response.end('<!doctype html><a id="navigate" href="/missing">Open</a>' +
      '<button id="same-doc" onclick="history.pushState({}, \'\', \'/settings\')">Settings</button>');
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  t.after(() => new Promise<void>((done) => server.close(() => done())));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const origin = `http://127.0.0.1:${address.port}`;
  const plan = join(folder, "plan.json");
  writeFileSync(plan, JSON.stringify({
    screens: [
      { label: "Expected 404", path: "/", click: "#navigate", expectPath: "/missing", expectStatus: 404 },
      { label: "Client navigation", path: "/", click: "#same-doc", expectPath: "/settings", expectStatus: 200 },
    ],
    viewports: { desktop: [800, 600] },
  }));

  const { stdout, stderr } = await execFileAsync(process.execPath,
    [script, origin, plan, join(folder, "out"), "--allow-actions"]);
  assert.equal(stderr, "");
  const { shots } = parseReport(stdout);
  assert.deepEqual(shots.map(({ status, httpStatus, issues }) => [status, httpStatus, issues]),
    [["ok", 404, []], ["ok", 200, []]]);
});

test("uses custom viewports and splits rows across sheets", (t) => {
  const original = readPlan();
  const [home, ...otherScreens] = original.screens;
  assert.ok(home);

  const plan = {
    ...original,
    screens: [{ ...home, label: 'Home "wide" & compact' }, ...otherScreens],
    viewports: { narrow: [320, 640] as [number, number] },
    rowsPerSheet: 2,
  };
  const { stdout } = runSheet(t, plan, "--allow-actions");
  const { shots, sheets } = parseReport(stdout);
  assert.equal(shots.length, 3);
  assert.ok(shots.every(({ viewport }) => viewport === "narrow"));
  assert.equal(sheets.length, 2);
  const [sheet] = sheets;
  assert.ok(sheet);
  const sheetMarkup = readFileSync(sheet.replace(/\.png$/, ".html"), "utf8");
  assert.match(sheetMarkup, /<html lang="en">/);
  assert.match(sheetMarkup, /alt="Screenshot of Home &quot;wide&quot; &amp; compact at the narrow viewport"/);
});

test("gives each screen and viewport combination its own screenshot file", (t) => {
  const { code, stdout } = runSheet(t, {
    screens: [
      { label: "Settings wide", path: "index.html" },
      { label: "Settings", path: "index.html" },
      { label: "Sheet", path: "index.html" },
    ],
    viewports: { desktop: [800, 600], "wide-desktop": [920, 640], "1": [800, 640] },
  });
  assert.equal(code, 0);
  const { shots, sheets } = parseReport(stdout);
  assert.equal(shots.length, 9);
  assert.ok(shots.every(({ file }) => file !== null && existsSync(file)));
  assert.equal(
    new Set([...sheets, ...shots.map(({ file }) => file)]).size,
    sheets.length + shots.length,
  );
});

test("rejects an invalid plan without capturing anything", (t) => {
  const plan = readPlan();
  plan.screens.push({ label: "Home", path: "index.html" });
  const { code, stderr, stdout } = runSheet(t, plan);
  assert.equal(code, 2);
  assert.equal(stdout, "");
  assert.match(stderr, /share the label "Home"/);
});

test("rejects an invalid project manifest before creating the output directory", (t) => {
  const project = writeProject(t, "next", ["app/products/[slug]/page.tsx"]);
  const output = join(project, "out");

  const cases = [
    ['{"dependencies":', /Unexpected end of JSON input/],
    ["null", /Expected a JSON object in project manifest/],
    ["[]", /Expected a JSON object in project manifest/],
    ['{"dependencies":null}', /Expected a JSON object for "dependencies"/],
  ] as const;

  for (const [manifest, message] of cases) {
    writeFileSync(join(project, "package.json"), manifest);

    const result = spawnSync(
      process.execPath,
      [script, "http://127.0.0.1:1/", "-", output, "--project-root", project],
      { encoding: "utf8", timeout: 30_000 },
    );

    assert.ifError(result.error);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, message);
    assert.equal(existsSync(output), false);
  }
});

test("captures XML overflow and flags a missing response only when HTTP status is expected", async (t) => {
  const folder = writeProject(t, "next", []);
  const server = createServer((request, response) => {
    if (request.url === "/wide.css") {
      response.setHeader("Content-Type", "text/css");
      response.end("main { display: block } content { display: block; width: 1800px }");
      return;
    }

    response.setHeader("Content-Type", "text/xml");
    response.end(
      '<?xml-stylesheet type="text/css" href="/wide.css"?><main><content>Wide</content></main>',
    );
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  t.after(() => new Promise<void>((closed) => server.close(() => closed())));

  const address = server.address();
  assert.ok(address && typeof address === "object");
  const url = `http://127.0.0.1:${address.port}`;
  const plan = join(folder, "plan.json");

  const sheetPlan = {
    viewports: { desktop: [800, 600] },
    screens: [
      { label: "XML", path: "/" },
      { label: "Expected HTTP", path: "about:blank", expectStatus: 404 },
      { label: "No HTTP expected", path: "about:blank" },
    ],
  } satisfies SheetPlan;
  writeFileSync(plan, JSON.stringify(sheetPlan));

  await assert.rejects(
    execFileAsync(process.execPath, [script, url, plan, join(folder, "out")], { timeout: 60_000 }),
    (error: Error & { code: number; stdout: string }) => {
      assert.equal(error.code, 1);
      const [xml, expected, blank] = parseReport(error.stdout).shots;

      assert.ok(xml?.file && existsSync(xml.file));
      assert.equal(xml.status, "issues");
      assert.deepEqual(xml.overflow, { width: 800, scrollWidth: 1800, offenders: ["content"] });

      assert.ok(expected?.file && existsSync(expected.file));
      assert.equal(expected.httpStatus, null);
      assert.equal(expected.status, "issues");
      assert.deepEqual(expected.issues, ["HTTP status unavailable, expected 404"]);

      assert.equal(blank?.status, "ok");
      assert.equal(blank.httpStatus, null);
      return true;
    },
  );
});

test("discovers routes across viewports and sitemap indexes alongside an explicit screen", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "nelcota-sheet-discovery-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const requests: string[] = [];
  let origin = "";
  const server = createServer((request, response) => {
    const path = request.url ?? "/";
    requests.push(path);
    if (path === "/sitemap.xml" || path === "/pages.xml") {
      response.setHeader("Content-Type", "application/xml");
      response.end(
        path === "/sitemap.xml"
          ? `<sitemapindex><sitemap><loc>${origin}/pages.xml</loc></sitemap></sitemapindex>`
          : `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
          <url><loc>${origin}/sitemap-only</loc></url>
          <url><loc>${origin}/linked</loc></url>
          <url><loc>https://outside.invalid/page</loc></url>
        </urlset>`,
      );
      return;
    }
    response.setHeader("Content-Type", "text/html; charset=utf-8");
    const links =
      path === "/"
        ? `
      <a href="/linked#section">Linked</a>
      <a href="/#/settings">Settings</a>
      <a href="#main">Skip to content</a>
      <a href="/sign-out">Sign out</a>
      <a href="/download" download>Download</a>
      <a href="https://outside.invalid/page">External</a>
      <form action="/submitted"><button>Submit</button></form>
      <script>
        if (innerWidth < 500) {
          const link = document.createElement("a");
          link.href = "/phone-only";
          link.textContent = "Phone screen";
          document.body.append(link);
        }
      </script>`
        : path === "/linked"
          ? '<a href="/deep">Deep</a>'
          : "";
    response.end(
      `<!doctype html><meta name="viewport" content="width=device-width"><body id="main"><h1>Screen</h1>${links}</body>`,
    );
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  t.after(() => new Promise<void>((closed) => server.close(() => closed())));

  const address = server.address();
  assert.ok(address && typeof address === "object");
  origin = `http://127.0.0.1:${address.port}`;
  const plan: SheetPlan = {
    discover: true,
    viewports: { desktop: [800, 600], phone: [390, 640] },
    screens: [{ label: "Private route", path: "/private" }],
  };
  const planFile = join(folder, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan));
  const result = await execFileAsync(
    process.execPath,
    [script, origin, planFile, join(folder, "out")],
    { timeout: 60_000 },
  );
  const report = parseReport(result.stdout);
  assert.deepEqual(report.discovery, {
    added: 6,
    limitReached: false,
    warnings: [],
    skipped: [{ url: `${origin}/sign-out`, origins: ["link"] }],
  });
  assert.deepEqual(
    [...new Set(report.shots.map(({ url }) => url.slice(origin.length)))].sort(),
    ["/", "/#/settings", "/deep", "/linked", "/phone-only", "/private", "/sitemap-only"].sort(),
  );
  assert.equal(report.shots.length, 14);
  assert.ok(report.shots.every(({ status, file }) => status === "ok" && file && existsSync(file)));
  assert.ok(!requests.some((path) => ["/sign-out", "/download", "/submitted"].includes(path)));
});

test("reports incomplete coverage when the discovery limit is reached", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "nelcota-sheet-limit-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const home = join(folder, "index.html");
  writeFileSync(home, '<h1>Home</h1><a href="./other.html">Other screen</a>');
  const planFile = join(folder, "plan.json");
  writeFileSync(
    planFile,
    JSON.stringify({ maxDiscoveredScreens: 1, viewports: { desktop: [800, 600] } }),
  );
  const result = spawnSync(
    process.execPath,
    [script, pathToFileURL(home).href, planFile, join(folder, "out")],
    {
      encoding: "utf8",
      timeout: 60_000,
    },
  );
  assert.ifError(result.error);
  assert.equal(result.status, 1, result.stderr);
  const report = parseReport(result.stdout);
  assert.equal(report.shots.length, 1);
  assert.deepEqual(report.discovery, { added: 1, limitReached: true, warnings: [] });
});

test("discovers unlinked project pages in Chromium using only the entry URL", async (t) => {
  const project = writeProject(t, "next", [
    "src/app/page.tsx",
    "src/app/(marketing)/archive/page.tsx",
    "src/app/library/[slug]/page.tsx",
    "src/app/health/route.ts",
    "src/app/_internal/page.tsx",
    "src/app/@modal/(.)overlay/page.tsx",
    "src/pages/support/index.tsx",
    "src/pages/api/status.ts",
    "src/pages/404.tsx",
  ]);
  const screens = new Map([
    ["/", '<h1>Home</h1><a href="/linked">Linked page</a>'],
    ["/archive", "<h1>Archive</h1>"],
    ["/support", "<h1>Support</h1>"],
    ["/linked", "<h1>Linked page</h1>"],
  ]);
  const server = createServer((request, response) => {
    const html = screens.get(request.url ?? "");
    response.statusCode = html ? 200 : 404;
    response.setHeader("Content-Type", "text/html; charset=utf-8");
    response.end(`<!doctype html><meta name="viewport" content="width=device-width">${html ?? ""}`);
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  t.after(() => new Promise<void>((closed) => server.close(() => closed())));

  const address = server.address();
  assert.ok(address && typeof address === "object");
  const url = `http://127.0.0.1:${address.port}`;
  const result = await execFileAsync(process.execPath, [script, url, "-", join(project, "out")], {
    cwd: project,
    env: { ...process.env, PW_DIR: process.env.PW_DIR || fileURLToPath(new URL("..", skill)) },
    timeout: 60_000,
  });

  const report = parseReport(result.stdout);
  assert.deepEqual(report.discovery, {
    added: 4,
    limitReached: false,
    warnings: [],
    source: {
      frameworks: ["next"],
      added: 2,
      parameterized: ["/library/[slug]"],
      generated: 0,
      runtime: 0,
      unresolved: ["/library/[slug]"],
    },
  });
  assert.equal(report.sheets.length, 1);
  assert.equal(report.shots.length, 12);
  assert.equal(new Set(report.shots.map(({ file }) => file)).size, 12);
  const coverage = JSON.parse(readFileSync(report.coverage, "utf8"));
  assert.equal(coverage.complete, false);
  assert.deepEqual(coverage.unresolved, ["/library/[slug]"]);
  assert.deepEqual(
    coverage.screens
      .filter(({ url }: { url: string }) => new URL(url).pathname === "/archive")
      .map(({ origins }: { origins: string[] }) => origins),
    [["source"], ["source"], ["source"]],
  );

  for (const [path] of screens) {
    const shots = report.shots.filter(({ url }) => new URL(url).pathname === path);
    assert.deepEqual(
      shots.map(({ viewport }) => viewport),
      ["mobile", "tablet", "desktop"],
    );
    assert.ok(shots.every(({ status, file }) => status === "ok" && file && existsSync(file)));
  }
});

test("combines build-generated dynamic routes with a live server route index", async (t) => {
  const project = writeProject(t, "next", [
    "app/page.tsx",
    "app/products/[slug]/page.tsx",
    "app/products/latest/page.tsx",
    "app/orders/[id]/page.tsx",
    ".next/prerender-manifest.json",
  ]);
  writeFileSync(
    join(project, ".next/prerender-manifest.json"),
    JSON.stringify({
      routes: {
        "/products/coffee-mug": { srcRoute: "/products/[slug]" },
        "/products/linen-bag": { srcRoute: "/products/[slug]" },
        "/products/[slug]": { srcRoute: "/products/[slug]" },
        "/api/metrics": { srcRoute: "/api/[name]" },
        "//outside.invalid/products/wrong": { srcRoute: "/products/[slug]" },
        "/orders/missing": { srcRoute: null },
      },
    }),
  );
  const orderPath = `/orders/${randomUUID()}`;
  const pages = new Map([
    ["/", "Home"],
    ["/products/latest", "Latest products"],
    ["/products/coffee-mug", "Coffee mug"],
    ["/products/linen-bag", "Linen bag"],
    [orderPath, "Live order"],
  ]);
  const server = createServer((request, response) => {
    if (request.url === "/.well-known/screen-sheet.json") {
      response.setHeader("Content-Type", "application/json");
      response.end(
        JSON.stringify({
          urls: [orderPath, "/orders/[id]", "/api/unmatched", "/products/coffee-mug"],
        }),
      );
      return;
    }
    const heading = pages.get(request.url ?? "");
    response.statusCode = heading ? 200 : 404;
    response.setHeader("Content-Type", "text/html");
    response.end(
      `<!doctype html><meta name="viewport" content="width=device-width"><h1>${heading ?? "Not found"}</h1>`,
    );
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  t.after(() => new Promise<void>((closed) => server.close(() => closed())));

  const address = server.address();
  assert.ok(address && typeof address === "object");
  const url = `http://127.0.0.1:${address.port}`;
  const result = await execFileAsync(
    process.execPath,
    [script, url, "-", join(project, "out"), "--project-root", project],
    { timeout: 60_000 },
  );
  const report = parseReport(result.stdout);
  assert.deepEqual(report.discovery, {
    added: 5,
    limitReached: false,
    warnings: [],
    source: {
      frameworks: ["next"],
      added: 3,
      parameterized: ["/orders/[id]", "/products/[slug]"],
      generated: 2,
      runtime: 1,
      unresolved: [],
    },
  });
  assert.equal(report.shots.length, 15);
  for (const path of pages.keys()) {
    const shots = report.shots.filter(({ url }) => new URL(url).pathname === path);
    assert.deepEqual(
      shots.map(({ viewport }) => viewport),
      ["mobile", "tablet", "desktop"],
    );
    assert.ok(shots.every(({ status, file }) => status === "ok" && file && existsSync(file)));
  }
});

test("reports invalid runtime route indexes and accepts empty or absent indexes", async (t) => {
  const project = writeProject(t, "next", ["app/products/[slug]/page.tsx"]);
  const indexPath = "/.well-known/screen-sheet.json";
  let indexBody: string | undefined;
  const server = createServer((request, response) => {
    if (request.url === indexPath && indexBody !== undefined) {
      response.setHeader("Content-Type", "application/json");
      response.end(indexBody);
      return;
    }

    response.statusCode = request.url === "/" ? 200 : 404;
    response.setHeader("Content-Type", "text/html");
    response.end("<!doctype html><h1>Page</h1>");
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  t.after(() => new Promise<void>((closed) => server.close(() => closed())));

  const address = server.address();
  assert.ok(address && typeof address === "object");
  const url = `http://127.0.0.1:${address.port}`;
  const plan = join(project, "plan.json");
  writeFileSync(plan, JSON.stringify({ viewports: { desktop: [800, 600] } } satisfies SheetPlan));

  const run = () =>
    execFileAsync(
      process.execPath,
      [script, url, plan, join(project, "out"), "--project-root", project],
      { timeout: 60_000 },
    );

  for (const body of ["null", '{"urls":null}']) {
    indexBody = body;

    await assert.rejects(run(), (error: Error & { code: number; stdout: string }) => {
      assert.equal(error.code, 1);
      const { discovery, shots } = parseReport(error.stdout);

      assert.deepEqual(discovery?.warnings, [
        `Invalid runtime route index at ${url}${indexPath}: expected a JSON object with a urls array.`,
      ]);
      assert.deepEqual(discovery?.source?.unresolved, ["/products/[slug]"]);
      assert.equal(shots[0]?.status, "ok");
      return true;
    });
  }

  for (const body of ['{"urls":[]}', undefined]) {
    indexBody = body;
    const { stdout } = await run();

    assert.deepEqual(parseReport(stdout).discovery?.warnings, []);
  }
});

test("captures live dynamic records in Chromium without a build, links, or a route index", async (t) => {
  const project = writeProject(t, "next", [
    "app/page.tsx",
    "app/products/[slug]/page.tsx",
    "app/orders/[id]/page.tsx",
    "app/private/[id]/page.tsx",
  ]);
  const products = Array.from({ length: 2 }, () => ({ slug: randomUUID() }));
  const order = { url: `/orders/${randomUUID()}` };
  const expected = ["/", ...products.map(({ slug }) => `/products/${slug}`), order.url];
  const requests: string[] = [];
  const server = createServer((request, response) => {
    const path = request.url ?? "";
    requests.push(path);
    if (path === "/api/v1/products" || path === "/api/dashboard") {
      response.setHeader("Content-Type", "application/json");
      response.end(
        JSON.stringify(
          path === "/api/v1/products"
            ? { data: { items: [...products, { slug: "../escape" }] } }
            : {
                data: [
                  order,
                  { href: "/orders/[id]" },
                  { href: "https://outside.invalid/orders/wrong" },
                  { id: "unrelated" },
                ],
              },
        ),
      );
      return;
    }
    response.statusCode = expected.includes(path) ? 200 : 404;
    response.setHeader("Content-Type", "text/html");
    const fetchData =
      path === "/"
        ? `<script>for (const endpoint of ['/api/v1/products', '/api/dashboard']) fetch(endpoint).then(response => response.json());</script>`
        : "";
    response.end(
      `<!doctype html><meta name="viewport" content="width=device-width"><h1>Live screen</h1>${fetchData}`,
    );
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  t.after(() => new Promise<void>((closed) => server.close(() => closed())));

  const address = server.address();
  assert.ok(address && typeof address === "object");
  const result = await execFileAsync(
    process.execPath,
    [
      script,
      `http://127.0.0.1:${address.port}`,
      "-",
      join(project, "out"),
      "--project-root",
      project,
    ],
    { timeout: 60_000 },
  );

  const report = parseReport(result.stdout);
  assert.deepEqual(report.discovery, {
    added: 4,
    limitReached: false,
    warnings: [],
    source: {
      frameworks: ["next"],
      added: 0,
      parameterized: ["/orders/[id]", "/private/[id]", "/products/[slug]"],
      generated: 0,
      runtime: 3,
      unresolved: ["/private/[id]"],
    },
  });
  assert.equal(report.shots.length, 12);
  assert.equal(new Set(report.shots.map(({ file }) => file)).size, 12);
  for (const path of expected) {
    const shots = report.shots.filter(({ url }) => new URL(url).pathname === path);
    assert.deepEqual(
      shots.map(({ viewport }) => viewport),
      ["mobile", "tablet", "desktop"],
    );
    assert.ok(shots.every(({ status, file }) => status === "ok" && file && existsSync(file)));
  }
  assert.ok(!existsSync(join(project, ".next")));
  assert.ok(
    requests.includes("/sitemap.xml") && requests.includes("/.well-known/screen-sheet.json"),
  );
  assert.ok(!requests.includes("/escape"));
});

test("prioritizes live collections and reports a truncated runtime scan", async (t) => {
  const project = writeProject(t, "next", ["app/products/[slug]/page.tsx"]);
  const planFile = join(project, "plan.json");
  const plan: SheetPlan = { viewports: { desktop: [800, 600] } };
  writeFileSync(planFile, JSON.stringify(plan));
  const productPath = "/products/notebook";
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (url.pathname.startsWith("/poll/")) {
      response.setHeader(
        "Content-Type",
        url.searchParams.get("type") === "json" ? "application/json" : "text/plain",
      );
      response.end("{}");
      return;
    }
    if (url.pathname === "/api/products") {
      response.setHeader("Content-Type", "application/json");
      response.end('{"items":[{"slug":"notebook"}]}');
      return;
    }

    response.setHeader("Content-Type", "text/html");

    if (url.pathname === "/") {
      const type = url.searchParams.get("type") === "json" ? "json" : "text";

      response.end(`<!doctype html><h1>Home</h1><script>
        Promise.all(Array.from({ length: 101 }, (_, index) => fetch('/poll/' + index + '?type=${type}').then(r => r.text())))
          .then(() => fetch('/api/products').then(r => r.json()));
      </script>`);
      return;
    }

    if (url.pathname === productPath) {
      response.end("<!doctype html><h1>Notebook</h1>");
      return;
    }

    response.statusCode = 404;
    response.end();
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  t.after(() => new Promise<void>((closed) => server.close(() => closed())));
  const address = server.address();
  assert.ok(address && typeof address === "object");

  const run = (type: string) =>
    execFileAsync(
      process.execPath,
      [
        script,
        `http://127.0.0.1:${address.port}/?type=${type}`,
        planFile,
        join(project, type),
        "--project-root",
        project,
      ],
      { timeout: 60_000 },
    );
  const verifyProduct = (report: SheetReport) => {
    assert.equal(report.discovery?.source?.runtime, 1);
    assert.deepEqual(report.discovery?.source?.unresolved, []);
    const shot = report.shots.find(({ url }) => new URL(url).pathname === productPath);
    assert.ok(shot?.status === "ok" && shot.file && existsSync(shot.file));
  };

  const textRun = parseReport((await run("text")).stdout);
  verifyProduct(textRun);
  assert.deepEqual(textRun.discovery?.warnings, []);

  await assert.rejects(run("json"), (error: unknown) => {
    assert.ok(error instanceof Error && "code" in error && "stdout" in error);
    assert.equal(error.code, 1);
    assert.ok(typeof error.stdout === "string");
    const report = parseReport(error.stdout);
    verifyProduct(report);
    assert.match(
      report.discovery?.warnings.join(" ") ?? "",
      /Runtime discovery skipped JSON responses/,
    );
    return true;
  });
});

test("matches only concrete dynamic page paths in rendered HTML output", (t) => {
  const project = writeProject(t, "astro", [
    "src/pages/news/[slug].astro",
    "src/pages/news/latest.astro",
    "src/pages/help/[...topic].astro",
    "dist/news/café/index.html",
    "dist/news/latest/index.html",
    "dist/news/[slug]/index.html",
    "dist/help/setup/windows/index.html",
    "dist/unrelated/index.html",
    "dist/404.html",
    "dist/500.html",
    "dist/200.html",
  ]);
  const source = sourceRoutes(project);
  const matcher = createRouteMatcher(source.paths, source.parameterized);
  const generated = generatedRoutes(project, source, matcher.matches);

  assert.deepEqual(generated.paths, ["/help/setup/windows", "/news/caf%C3%A9"]);
  assert.deepEqual(generated.warnings, []);
  assert.deepEqual(matcher.unmatched(["/news/latest", "/news/caf%C3%A9/"]), ["/help/[...topic]"]);
});

test("normalizes escaped Next path segments in static routes, patterns, builds and runtime URLs", (t) => {
  const root = writeProject(t, "next", [
    "app/%5fstore/page.tsx", "app/%5fstore/[id]/page.tsx", ".next/prerender-manifest.json",
  ]);
  const source = sourceRoutes(root);
  assert.deepEqual(source.paths, ["/_store"]);
  assert.deepEqual(source.parameterized, ["/_store/[id]"]);
  const matcher = createRouteMatcher(source.paths, source.parameterized, "next");
  assert.deepEqual(matcher.unmatched(["/_store/42"]), []);
  writeFileSync(join(root, ".next/prerender-manifest.json"), JSON.stringify({
    routes: { "/_store/42": { srcRoute: "/_store/[id]" } },
  }));
  assert.deepEqual(generatedRoutes(root, source, matcher.matches).paths, ["/_store/42"]);
  const base = new URL("http://localhost/");
  const inference = createRuntimeRouteInference(base, source.parameterized, matcher.matches);
  assert.deepEqual(inference.inferRoutes(new URL("/api/_store", base), [{ id: 42 }]), ["http://localhost/_store/42"]);
});

test("credits a capture to its most specific Next route and reports unknown precedence", () => {
  const patterns = ["/docs/[...parts]", "/docs/[slug]"];
  const next = createRouteMatcher([], patterns, "next");
  assert.deepEqual(next.coverage(["/docs/intro"]), { unresolved: ["/docs/[...parts]"], ambiguous: [] });
  assert.deepEqual(next.coverage(["/docs/intro", "/docs/guides/setup"]), { unresolved: [], ambiguous: [] });

  const unknown = createRouteMatcher([], patterns);
  assert.deepEqual(unknown.coverage(["/docs/intro"]), {
    unresolved: patterns, ambiguous: [{ path: "/docs/intro", patterns }],
  });
});

test("lets SvelteKit, Astro and Nuxt rest parameters match no segments, unlike Next.js", () => {
  for (const framework of ["@sveltejs/kit", "astro", "nuxt"]) {
    const middle = createRouteMatcher([], ["/a/[...rest]/b"], framework);
    assert.deepEqual(middle.coverage(["/a/b"]).unresolved, [], framework);
    assert.ok(middle.matches("/a/b"), framework);
    const root = createRouteMatcher([], ["/[...path]"], framework);
    assert.deepEqual(root.coverage(["/"]).unresolved, [], framework);
  }

  const next = createRouteMatcher([], ["/docs/[...slug]", "/shop/[[...slug]]"], "next");
  assert.deepEqual(next.coverage(["/docs", "/shop"]).unresolved, ["/docs/[...slug]"]);
  assert.equal(next.matches("/docs"), false);
});

test("credits the non-rest route when a SvelteKit, Astro or Nuxt rest parameter matches no segments", () => {
  for (const framework of ["@sveltejs/kit", "astro", "nuxt"]) {
    const lang = createRouteMatcher([], ["/[lang]", "/[lang]/[...rest]"], framework);
    assert.deepEqual(lang.coverage(["/en"]), { unresolved: ["/[lang]/[...rest]"], ambiguous: [] }, framework);
    const blog = createRouteMatcher([], ["/blog/[slug]", "/blog/[slug]/[...rest]"], framework);
    assert.deepEqual(blog.coverage(["/blog/a"]), { unresolved: ["/blog/[slug]/[...rest]"], ambiguous: [] }, framework);
  }
});

test("ranks SvelteKit matchers and optional parameters by precedence", () => {
  const patterns = ["/[[lang]]", "/[id=integer]", "/[slug]", "/[...rest]"];
  const kit = createRouteMatcher([], patterns, "@sveltejs/kit");
  assert.deepEqual(kit.coverage(["/7"]).unresolved, ["/[[lang]]", "/[slug]", "/[...rest]"]);
  const optional = createRouteMatcher([], ["/[[lang]]", "/[...rest]"], "@sveltejs/kit");
  assert.deepEqual(optional.coverage(["/en"]), { unresolved: ["/[...rest]"], ambiguous: [] });
  const required = createRouteMatcher([], ["/[[lang]]/about", "/[lang]/about"], "@sveltejs/kit");
  assert.deepEqual(required.coverage(["/en/about"]), { unresolved: ["/[[lang]]/about"], ambiguous: [] });
});

test("infers collection routes under a rest segment that matches no segments", () => {
  const base = new URL("https://app.example");
  const patterns = ["/docs/[...path]/[slug]"];
  const matcher = createRouteMatcher([], patterns, "@sveltejs/kit");
  const inference = createRuntimeRouteInference(base, patterns, matcher.matches, "", matcher.restMayBeEmpty);
  assert.deepEqual(inference.inferRoutes(new URL("/api/docs", base), [{ slug: "intro" }]),
    [new URL("/docs/intro", base).href]);
});

test("uses the parameter name before a SvelteKit matcher", (t) => {
  const project = writeProject(t, "@sveltejs/kit", [
    "src/routes/products/[id=integer]/+page.svelte", "src/routes/[[lang=locale]]/about/+page.svelte",
  ]);
  const source = sourceRoutes(project);
  assert.deepEqual(source.parameterized, ["/[[lang=locale]]/about", "/products/[id=integer]"]);

  const base = new URL("https://app.example");
  const matcher = createRouteMatcher(source.paths, source.parameterized, "@sveltejs/kit");
  assert.deepEqual(matcher.coverage(["/about", "/products/7"]).unresolved, []);
  const inference = createRuntimeRouteInference(base, source.parameterized, matcher.matches);
  assert.deepEqual(inference.inferRoutes(new URL("/api/products", base), [{ id: 7 }]),
    [new URL("/products/7", base).href]);
});

test("infers runtime collection routes in the application prefix", () => {
  const base = new URL("https://app.example/app/");
  const patterns = ["/products/[slug]"];
  const matcher = createRouteMatcher([], patterns);
  const inference = createRuntimeRouteInference(base, patterns, matcher.matches, "/app");
  for (const endpoint of ["/app/api/products", "/api/products"]) {
    assert.deepEqual(inference.inferRoutes(new URL(endpoint, base), [{ slug: "demo" }]),
      ["https://app.example/app/products/demo"]);
  }
  assert.equal(inference.normalizeUrl("/products/other"), undefined);
});

test("infers runtime URLs from JSON without a browser or build", () => {
  const base = new URL("https://app.example");
  const patterns = ["/products/[slug]", "/orders/[id]"];
  const matcher = createRouteMatcher(["/products/latest"], patterns);
  const inference = createRuntimeRouteInference(base, patterns, matcher.matches);
  const payload = {
    data: {
      products: [
        { url: "/products/linked", slug: "ignored-slug" },
        { slug: "café" },
        { slug: "invalid\u0000name" },
        { slug: "invalid\u001fname" },
        { slug: "nested/path" },
        { slug: "nested\\path" },
        { path: "/products/latest", slug: "catalogued" },
        { url: "https://outside.example/products/nope", slug: ".." },
        { slug: "café" },
        { permalink: "/orders/42" },
      ],
    },
  };

  assert.deepEqual(inference.inferRoutes(new URL("/api/v1/products", base), payload), [
    new URL("/products/linked", base).href,
    new URL("/orders/42", base).href,
    new URL("/products/caf%C3%A9", base).href,
    new URL("/products/catalogued", base).href,
  ]);
  assert.deepEqual(inference.inferRoutes(new URL("/feed", base), payload), [
    new URL("/products/linked", base).href,
    new URL("/orders/42", base).href,
  ]);
});

test("reads the standard Next.js MDX, SvelteKit, Nuxt and Astro page conventions", (t) => {
  const projects = [
    {
      framework: "next",
      files: ["app/docs/page.mdx", "pages/guide.mdx"],
      paths: ["/docs", "/guide"],
    },
    {
      framework: "@sveltejs/kit",
      files: ["src/routes/(group)/team/+page.svelte", "src/routes/admin/+page@.svelte", "src/routes/api/+server.ts"],
      paths: ["/admin", "/team"],
    },
    {
      framework: "nuxt",
      files: [
        "app/pages/(group)/settings/index.vue", "app/pages/report.tsx", "app/pages/plain.mjs", "app/pages/notes.md",
      ],
      paths: ["/plain", "/report", "/settings"],
    },
    {
      framework: "astro",
      files: ["src/pages/about.md", "src/pages/feed.xml.ts", "src/pages/404.astro"],
      paths: ["/about"],
    },
  ];
  for (const { framework, files, paths } of projects) {
    const project = writeProject(t, framework, files);
    assert.deepEqual(sourceRoutes(project), {
      frameworks: [framework],
      paths,
      parameterized: [],
    });
  }
});

test("accepts a trailing-slash redirect and captures both spellings once", async (t) => {
  const project = writeProject(t, "next", ["app/page.tsx", "app/settings/page.tsx"]);
  const { code, report, coverage } = await runHttpFixture(t, (request, response) => {
    const path = request.url ?? "/";
    if (path === "/sitemap.xml") {
      response.writeHead(404).end();
      return;
    }
    // Redirect only the fixture's own routes, so a request path never chooses the redirect target.
    const canonical = new Map([["/settings", "/settings/"], ["/about", "/about/"]]).get(path);
    if (canonical) {
      response.writeHead(308, { Location: canonical }).end();
      return;
    }
    if (path !== "/" && !path.endsWith("/")) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "Content-Type": "text/html" }).end(path === "/"
      ? '<a href="/settings/">Settings</a><a href="/about/">About</a>'
      : "<p>Page</p>");
  }, "/", {}, "--project-root", project, "--require-coverage");

  assert.equal(code, 0);
  assert.equal(coverage.complete, true);
  assert.deepEqual(report.shots.map(({ url }) => new URL(url).pathname).sort(), ["/", "/about/", "/settings"]);
  const settings = report.shots.find(({ url }) => new URL(url).pathname === "/settings");
  assert.equal(settings?.status, "ok");
  assert.match(settings.finalUrl ?? "", /\/settings\/$/);
});

test("follows sitemap redirects and treats a protected or missing root sitemap as absent", async (t) => {
  const page = (response: Parameters<RequestListener>[1]) =>
    response.writeHead(200, { "Content-Type": "text/html" }).end("<p>Page</p>");
  const redirected = await runHttpFixture(t, (request, response) => {
    if (request.url === "/sitemap.xml") {
      response.writeHead(301, { Location: "/sitemap_index.xml" }).end();
    } else if (request.url === "/sitemap_index.xml") {
      response.writeHead(200, { "Content-Type": "application/xml" })
        .end("<urlset><url><loc>/from-sitemap</loc></url></urlset>");
    } else {
      page(response);
    }
  }, "/", {}, "--require-coverage");

  assert.equal(redirected.code, 0);
  assert.deepEqual(redirected.report.discovery?.warnings, []);
  assert.deepEqual(redirected.report.shots.map(({ url }) => new URL(url).pathname), ["/", "/from-sitemap"]);

  const rootResponses: [number, Record<string, string>][] = [
    [401, {}],
    [403, {}],
    [307, { Location: "/login" }],
    [302, { Location: "https://outside.invalid/sitemap.xml" }],
  ];
  for (const [status, headers] of rootResponses) {
    const { code, report } = await runHttpFixture(t, (request, response) => {
      if (request.url === "/sitemap.xml") {
        response.writeHead(status, headers).end();
      } else {
        page(response);
      }
    }, "/", {}, "--require-coverage");

    assert.equal(code, 0, `root sitemap HTTP ${status}`);
    assert.deepEqual(report.discovery?.warnings, []);
  }

  // Requesting a sign-out URL with the plan's session would end that session before the capture.
  const signOutSitemaps: ((response: Parameters<RequestListener>[1]) => void)[] = [
    (response) => response.writeHead(302, { Location: "/logout" }).end(),
    (response) => response.writeHead(200, { "Content-Type": "application/xml" })
      .end("<sitemapindex><sitemap><loc>/logout</loc></sitemap></sitemapindex>"),
  ];
  for (const sitemap of signOutSitemaps) {
    const requested: string[] = [];
    const { code, report } = await runHttpFixture(t, (request, response) => {
      requested.push(request.url ?? "");
      if (request.url === "/sitemap.xml") sitemap(response);
      else page(response);
    }, "/", {});

    // Every discovery warning makes the run exit 1, so the skipped URL is reported.
    assert.equal(code, 1);
    assert.ok(!requested.includes("/logout"), requested.join(", "));
    assert.match(report.discovery?.warnings.join("\n") ?? "", /sign-out or destructive URL/);
    assert.deepEqual(report.shots.map(({ url }) => new URL(url).pathname), ["/"]);
  }
});

test("skips session and destructive links in paths, hash routes and action parameters", () => {
  const base = new URL("https://app.example/");
  const skipped = [
    "/logout", "/logout.php", "/auth/logoff", "/users/sign_out", "/signoff", "/wp-login.php?action=logout",
    "/session/destroy", "/account/delete", "/newsletter/unsubscribe", "/account/deactivate", "/#/logout",
    "/user/deleteAccount", "/logoutAll", "/Account/LogOff", "/items/delete-item", "/api/users/1?_method=DELETE",
    "/#/settings?action=logout",
  ];
  for (const path of skipped) assert.equal(screenUrl(path, base), undefined, path);

  const kept = [
    "/settings", "/deleted-items", "/catalog?sort=price", "/#/settings", "/blog/how-to-delete-files",
    "/search?q=delete", "/docs/api-reference/when-to-destroy-a-session", "/login?next=/logout", "/sign-in",
  ];
  for (const path of kept) assert.ok(screenUrl(path, base), path);
});

test("decodes percent-encoded segments before checking for session and destructive actions", () => {
  const base = new URL("https://app.example/");
  for (const path of ["/log%20out", "/Sign%20Off", "/sign%2Dout", "/%64elete", "/account/%64elete%20account"]) {
    assert.equal(screenUrl(path, base), undefined, path);
  }
  for (const path of ["/%E0%A4%A", "/notes/%ZZ", "/?logout", "/log%2520out"]) assert.ok(screenUrl(path, base), path);
});

test("reports skipped project routes and leaves their coverage incomplete", async (t) => {
  const project = writeProject(t, "next", [
    "app/page.tsx", "app/blog/how-to-delete-files/page.tsx", "app/account/delete/page.tsx",
  ]);
  const { code, report, coverage } = await runHttpFixture(t, (request, response) => {
    if (request.url === "/sitemap.xml") {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "Content-Type": "text/html" }).end('<a href="/account/delete">Delete</a>');
  }, "/", {}, "--project-root", project, "--require-coverage");

  assert.equal(code, 1);
  assert.deepEqual(report.shots.map(({ url }) => new URL(url).pathname).sort(), ["/", "/blog/how-to-delete-files"]);
  assert.equal(report.discovery?.skipped?.length, 1);
  assert.match(report.discovery?.skipped?.[0]?.url ?? "", /\/account\/delete$/);
  assert.deepEqual(report.discovery?.skipped?.[0]?.origins, ["source", "link"]);
  assert.equal(coverage.complete, false);
  assert.deepEqual(coverage.skipped, report.discovery?.skipped);
});

test("reports a capture redirected to sign-out and labels discovered paths decoded", async (t) => {
  const { code, report } = await runHttpFixture(t, (request, response) => {
    if (request.url === "/sitemap.xml") {
      response.writeHead(404).end();
    } else if (request.url === "/go") {
      response.writeHead(302, { Location: "/logout" }).end();
    } else {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
        .end('<a href="/go">Go</a><a href="/caf%C3%A9">Café</a>');
    }
  }, "/", {});

  assert.equal(code, 1);
  const redirected = report.shots.find(({ url }) => new URL(url).pathname === "/go");
  assert.match(redirected?.issues[0] ?? "", /^Reached a sign-out or destructive URL: .*\/logout/);
  assert.ok(report.shots.some(({ screen }) => screen === "Route /café"));
});

test("applies the plan's navigation timeout to sitemap and route index requests", async (t) => {
  const project = writeProject(t, "next", ["app/page.tsx", "app/products/[slug]/page.tsx"]);
  const slowly = (response: Parameters<RequestListener>[1], type: string, body: string) =>
    setTimeout(() => response.writeHead(200, { "Content-Type": type }).end(body), 5_500);
  const { code, report } = await runHttpFixture(t, (request, response) => {
    if (request.url === "/sitemap.xml") {
      slowly(response, "application/xml", "<urlset><url><loc>/from-sitemap</loc></url></urlset>");
    } else if (request.url === "/.well-known/screen-sheet.json") {
      slowly(response, "application/json", JSON.stringify({ urls: ["/products/mug"] }));
    } else {
      response.writeHead(200, { "Content-Type": "text/html" }).end("<p>Page</p>");
    }
  }, "/", { navigationTimeout: 10_000 }, "--project-root", project);

  assert.deepEqual(report.discovery?.warnings, []);
  assert.equal(code, 0);
  assert.deepEqual(report.shots.map(({ url }) => new URL(url).pathname).sort(), ["/", "/from-sitemap", "/products/mug"]);
});

test("applies the plan's navigation timeout to each page load", async (t) => {
  assert.equal(parsePlan({}).navigationTimeout, 30_000);
  assert.throws(() => parsePlan({ navigationTimeout: 500 }), /navigationTimeout/);

  const slow: RequestListener = (_request, response) => {
    setTimeout(() => response.writeHead(200, { "Content-Type": "text/html" }).end("<p>Slow</p>"), 1_500);
  };
  const screens = [{ label: "Slow", path: "/" }];
  const short = await runHttpFixture(t, slow, "/", { screens, navigationTimeout: 1_000 });
  assert.equal(short.code, 1);
  assert.equal(short.report.shots[0]?.status, "failed");
  assert.match(short.report.shots[0]?.issues[0] ?? "", /Timeout 1000ms/);

  const long = await runHttpFixture(t, slow, "/", { screens, navigationTimeout: 5_000 });
  assert.equal(long.code, 0);
  assert.equal(long.report.shots[0]?.status, "ok");
});

test("opens a file directory link at its index.html and drops directories without one", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "nelcota-sheet-file-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  mkdirSync(join(folder, "guide"));
  mkdirSync(join(folder, "assets"));
  const page = (body: string) => `<!doctype html><meta name="viewport" content="width=device-width">${body}`;
  writeFileSync(join(folder, "index.html"), page('<a href="./">Home</a><a href="guide/">Guide</a><a href="assets/">Assets</a>'));
  writeFileSync(join(folder, "guide", "index.html"), page('<a href="../index.html">Home</a>'));
  const plan = join(folder, "plan.json");
  writeFileSync(plan, JSON.stringify({ viewports: { desktop: [800, 600] } }));
  const result = spawnSync(
    process.execPath,
    [script, pathToFileURL(`${folder}/`).href, plan, join(folder, "out")],
    { encoding: "utf8", timeout: 60_000 },
  );

  assert.equal(result.status, 0, result.stderr);
  const { shots } = parseReport(result.stdout);
  assert.deepEqual(shots.map(({ screen, status }) => [screen, status]), [
    ["Route /index.html", "ok"],
    ["Route /guide/index.html", "ok"],
  ]);
});

test("starts file discovery at a directory's index.html", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "nelcota-sheet-file-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const site = join(folder, "site");
  const empty = join(folder, "empty");
  writeSite(site);
  mkdirSync(empty);
  const plan = join(folder, "plan.json");
  writeFileSync(plan, JSON.stringify({ viewports: { desktop: [800, 600] } }));
  const run = (directory: string) => spawnSync(
    process.execPath,
    [script, pathToFileURL(`${directory}/`).href, plan, join(folder, "out")],
    { encoding: "utf8", timeout: 60_000 },
  );

  const result = run(site);
  assert.equal(result.status, 0, result.stderr);
  const [shot] = parseReport(result.stdout).shots;
  assert.match(shot?.url ?? "", /\/site\/index\.html$/);
  assert.equal(shot?.status, "ok");

  const missing = run(empty);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /directory with index\.html/);
});

test("gives labels in any script their own slug", () => {
  assert.equal(screenSlug("Home page"), "home-page");
  assert.equal(screenSlug("Résumé builder"), "resume-builder");
  assert.equal(screenSlug("設定"), "設定");
  // Compatibility letters fold to the same lowercase slug as their plain spelling.
  assert.equal(screenSlug("ℌome"), "home");
  assert.notEqual(screenSlug("🚀"), screenSlug("🎉"));
  assert.ok(screenSlug("🚀"));
  for (const [first, second] of [["ดี", "ดู"], ["कि", "का"], ["カード", "ガード"]] as const) {
    assert.notEqual(screenSlug(first), screenSlug(second), `${first} ${second}`);
  }
  assert.doesNotThrow(() => parsePlan({ screens: [{ label: "設定", path: "/a" }, { label: "ホーム", path: "/b" }] }));
  assert.doesNotThrow(() => parsePlan({ screens: [{ label: "Café", path: "/a" }, { label: "Cafe", path: "/b" }] }));
});

test("shortens long slugs with a hash that keeps them distinct", () => {
  const first = screenSlug(`Route /search?q=${"a".repeat(250)}`);
  const second = screenSlug(`Route /search?q=${"a".repeat(249)}b`);
  assert.ok(first.length <= 89, first);
  assert.match(first, /^route-search-q-a+-[\da-f]{8}$/);
  assert.notEqual(first, second);
});

test("gives labels that share a slug their own screenshot files", (t) => {
  const { code, stdout } = runSheet(t, {
    screens: [{ label: "Café", path: "index.html" }, { label: "Cafe", path: "index.html" }],
    viewports: { desktop: [800, 600] },
  });
  assert.equal(code, 0);
  const files = parseReport(stdout).shots.map(({ file }) => file && file.split(/[\\/]/).at(-1));
  assert.deepEqual(files, ["cafe-desktop.png", "cafe-desktop-2.png"]);
});

test("names the overflowing element past fixed and horizontally clipped content", async (t) => {
  const { report } = await runHttpFixture(t, (_request, response) => {
    response.writeHead(200, { "Content-Type": "text/html" }).end(`<!doctype html>
      <meta name="viewport" content="width=device-width">
      <style>
        body { margin: 0; }
        header { position: fixed; top: 0; left: 0; width: 100%; }
        header span { display: block; width: 2000px; height: 10px; }
        .carousel { display: flex; overflow-x: auto; }
        .carousel div { flex: 0 0 300px; height: 50px; }
        #culprit { width: 900px; height: 20px; }
        #wider { width: 1200px; height: 20px; }
      </style>
      <header><span id="menu"></span></header>
      <div class="carousel"><div class="a"></div><div class="b"></div><div class="c"></div><div class="d"></div></div>
      <div id="culprit"></div>
      <div id="wider"></div>`);
  }, "/", { viewports: { phone: [390, 800] }, screens: [{ label: "Page", path: "/" }] });

  assert.deepEqual(report.shots[0]?.overflow?.offenders, ["div#wider", "div#culprit"]);
});

test("rejects unknown keys at every plan level", (t) => {
  const screen = { label: "Home", path: "/" };
  const cases = [
    [{ screens: [screen], expectstatus: 404 }, 'Unknown key "expectstatus" in the plan'],
    [{ screens: [screen, { ...screen, label: "Typo", waitfor: "#ready" }] }, 'Unknown key "waitfor" in screens[1]'],
    [{ screens: [{ ...screen, waitFor: { selector: "#a", txt: "Ready" } }] }, 'Unknown key "txt" in screens[0].waitFor'],
    [
      { screens: [{ ...screen, waitFor: { selector: "#a", attribute: { name: "data-x", value: "1", exact: true } } }] },
      'Unknown key "exact" in screens[0].waitFor.attribute',
    ],
  ] as const;
  for (const [plan, message] of cases) {
    assert.throws(() => parsePlan(plan), { message });
  }

  const plan = readPlan();
  const typo = { label: "Typo", path: "index.html", expectstatus: 404 };
  const result = runSheet(t, { ...plan, screens: [...plan.screens, typo] } as SheetPlan);
  assert.equal(result.code, 2);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /Unknown key "expectstatus" in screens\[3\]/);
});

test("removes sheets left by an earlier run into the same folder", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "nelcota-sheet-rerun-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  writeSite(folder);
  const out = join(folder, "out");
  const run = (screens: SheetPlan["screens"]) => {
    const planFile = join(folder, "plan.json");
    writeFileSync(planFile, JSON.stringify({ screens, viewports: { desktop: [800, 600] }, rowsPerSheet: 1 }));
    const result = spawnSync(process.execPath, [script, pathToFileURL(`${folder}/`).href, planFile, out],
      { encoding: "utf8", timeout: 60_000 });
    assert.equal(result.status, 0, result.stderr);
    return parseReport(result.stdout);
  };

  const first = run(["One", "Two", "Three"].map((label) => ({ label, path: "index.html" })));
  assert.equal(first.sheets.length, 3);
  writeFileSync(join(out, "notes.txt"), "kept");
  const second = run([{ label: "Only", path: "index.html" }]);

  assert.deepEqual(second.sheets.map((sheet) => sheet.split(/[\\/]/).at(-1)), ["sheet-1.png"]);
  for (const name of ["sheet-2.png", "sheet-2.html", "sheet-3.png", "sheet-3.html"]) {
    assert.equal(existsSync(join(out, name)), false, name);
  }
  assert.ok(existsSync(join(out, "sheet-1.html")));
  assert.ok(existsSync(join(out, "notes.txt")));
});

test("captures a full page and keeps its sheet thumbnail at the common height", async (t) => {
  const pngHeight = (file: string) => readFileSync(file).readUInt32BE(20);
  const { code, report } = await runHttpFixture(t, (_request, response) => {
    response.writeHead(200, { "Content-Type": "text/html" }).end(
      '<!doctype html><body style="margin: 0"><div style="height: 6000px">Tall</div>');
  }, "/", { screens: [{ label: "Tall", path: "/", fullPage: true }] });

  assert.equal(code, 0);
  const [shot] = report.shots;
  assert.ok(shot?.file);
  assert.equal(pngHeight(shot.file), 6000);
  const [sheet] = report.sheets;
  assert.ok(sheet);
  // The sheet page is 800px tall, so a taller screenshot would make the sheet longer.
  assert.ok(pngHeight(sheet) <= 800, `sheet height ${pngHeight(sheet)}`);
  assert.match(readFileSync(sheet.replace(/\.png$/, ".html"), "utf8"),
    /<a href="tall-desktop\.png"><img src="tall-desktop\.png" [^>]*height="400">/);
});

test("reports why a storage state could not be read", (t) => {
  const missing = join(tmpdir(), `nelcota-sheet-missing-${randomUUID()}.json`);
  const { code, stderr, stdout } = runSheet(t, { ...readPlan(), storageState: missing });

  assert.equal(code, 2);
  assert.equal(stdout, "");
  assert.match(stderr, /^Error reading storage state from .+: ENOENT: no such file or directory/);
});

test("applies the plan's session, locale and color scheme to captures and discovery requests", async (t) => {
  const project = writeProject(t, "next", ["app/page.tsx", "app/products/[slug]/page.tsx"]);
  const state = join(project, "state.json");
  writeFileSync(state, JSON.stringify({
    cookies: [{
      name: "session", value: "signed-in", domain: "127.0.0.1", path: "/",
      expires: -1, httpOnly: false, secure: false, sameSite: "Lax",
    }],
    origins: [],
  }));
  const seen = new Map<string, { cookie?: string | undefined; language?: string | undefined }>();
  const { code } = await runHttpFixture(t, (request, response) => {
    const url = new URL(request.url ?? "/", "http://fixture.invalid");
    seen.set(url.pathname, { cookie: request.headers.cookie, language: request.headers["accept-language"] });
    if (url.pathname === "/probe") {
      seen.set(`probe ${url.search}`, {});
      response.writeHead(204).end();
    } else if (url.pathname === "/sitemap.xml") {
      response.writeHead(200, { "Content-Type": "application/xml" }).end("<urlset></urlset>");
    } else if (url.pathname === "/.well-known/screen-sheet.json") {
      response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ urls: ["/products/mug"] }));
    } else {
      response.writeHead(200, { "Content-Type": "text/html" }).end(`<p>Page</p><script>
        const dark = matchMedia("(prefers-color-scheme: dark)").matches;
        fetch("/probe?" + new URLSearchParams({ language: navigator.language, dark }));
      </script>`);
    }
  }, "/", { storageState: state, locale: "pt-BR", colorScheme: "dark" }, "--project-root", project);

  assert.equal(code, 0);
  for (const path of ["/", "/products/mug", "/sitemap.xml", "/.well-known/screen-sheet.json"]) {
    assert.equal(seen.get(path)?.cookie, "session=signed-in", path);
  }
  assert.match(seen.get("/products/mug")?.language ?? "", /^pt-BR/);
  assert.ok(seen.has("probe ?language=pt-BR&dark=true"), [...seen.keys()].join());
});

test("scopes discovery to an explicit basePath or to the whole origin with /", async (t) => {
  const project = writeProject(t, "next", ["app/page.tsx", "app/settings/page.tsx"]);
  const listener = (requested: string[]): RequestListener => (request, response) => {
    const path = request.url ?? "/";
    requested.push(path);
    if (path.endsWith("/sitemap.xml")) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "Content-Type": "text/html" }).end(
      '<a href="/app/help">Help</a><a href="/other">Other</a>');
  };
  const paths = ({ shots }: SheetReport) => shots.map(({ url }) => new URL(url).pathname).sort();

  const scoped: string[] = [];
  const app = await runHttpFixture(t, listener(scoped), "/app/start", { basePath: "/app" },
    "--project-root", project);
  assert.equal(app.code, 0);
  assert.deepEqual(paths(app.report), ["/app/", "/app/help", "/app/settings", "/app/start"]);
  assert.ok(scoped.includes("/app/sitemap.xml"));

  const whole: string[] = [];
  const origin = await runHttpFixture(t, listener(whole), "/app/", { basePath: "/" }, "--project-root", project);
  assert.equal(origin.code, 0);
  assert.deepEqual(paths(origin.report), ["/", "/app/", "/app/help", "/other", "/settings"]);
  assert.ok(whole.includes("/sitemap.xml"));
});

test("fails a click or waitFor selector that matches more than one element", async (t) => {
  const { code, report } = await runHttpFixture(t, (_request, response) => {
    response.writeHead(200, { "Content-Type": "text/html" }).end(
      "<button>One</button><button>Two</button><p>First</p><p>Second</p>");
  }, "/", { screens: [
    { label: "Click", path: "/", click: "button" },
    { label: "Wait", path: "/", waitFor: "p" },
    { label: "Single", path: "/", waitFor: "p >> nth=1" },
  ] }, "--allow-actions");

  assert.equal(code, 1);
  assert.deepEqual(report.shots.map(({ status }) => status), ["failed", "failed", "ok"]);
  for (const shot of report.shots.slice(0, 2)) {
    assert.match(shot.issues[0] ?? "", /strict mode violation: .* resolved to 2 elements/);
  }
});

test("skips a destructive path that carries a session path parameter", () => {
  const base = new URL("https://app.example/");
  for (const path of ["/account/delete;jsessionid=ABC123", "/items/delete-item;jsessionid=ABC123"]) {
    assert.equal(screenUrl(path, base), undefined, path);
  }
  assert.ok(screenUrl("/settings;jsessionid=ABC123", base));
});

test("does not request image map areas marked as downloads", async (t) => {
  const requested: string[] = [];
  const { code, report } = await runHttpFixture(t, (request, response) => {
    requested.push(request.url ?? "");
    if (request.url === "/sitemap.xml") {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "Content-Type": "text/html" }).end(request.url === "/"
      ? '<map name="m"><area href="/export" download shape="rect" coords="0,0,10,10">' +
        '<area href="/mapped" shape="rect" coords="10,0,20,10"></map>'
      : "<p>Page</p>");
  }, "/", {});

  assert.equal(code, 0);
  assert.ok(!requested.includes("/export"), requested.join(", "));
  assert.deepEqual(report.shots.map(({ url }) => new URL(url).pathname), ["/", "/mapped"]);
});

test("accepts a destination that only adds an in-page anchor", async (t) => {
  const { code, report } = await runHttpFixture(t, (_request, response) => {
    response.writeHead(200, { "Content-Type": "text/html" })
      .end('<h1 id="intro">Docs</h1><script>history.replaceState(null, "", "#intro")</script>');
  }, "/", { screens: [{ label: "Docs", path: "/docs" }] }, "--require-coverage");

  assert.equal(report.shots[0]?.status, "ok", report.shots[0]?.issues.join("; "));
  assert.equal(code, 0);
});

test("lists each discovery origin once for a screen that a planned state also starts from", (t) => {
  const { stdout } = runSheet(t, {
    discover: true,
    viewports: { desktop: [800, 600] },
    screens: [
      { label: "Home", path: "index.html" },
      { label: "Sign in with error", path: "form.html", click: "#submit", waitFor: "#error:not(:empty)" },
      { label: "Form", path: "form.html" },
    ],
  }, "--allow-actions");
  const coverage = JSON.parse(readFileSync(parseReport(stdout).coverage, "utf8"));
  for (const { screen, origins } of coverage.screens) {
    assert.equal(new Set(origins).size, origins.length, `${screen}: ${origins.join(", ")}`);
  }
});
