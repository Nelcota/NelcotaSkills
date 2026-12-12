import { readFileSync } from "node:fs";
import type { ViewportReport } from "./comparison.mts";
import { cropSize, fontSource } from "./evidence.mts";
import type { transitions } from "./sweep.mts";

type Ranges = ReturnType<typeof transitions>;
type Runs = ReturnType<typeof reportData>;

function reportData(viewports: ViewportReport[]) {
  return viewports.map(
    ({
      name,
      width,
      height,

      screenshot,
      report,
      coverageReport,
      findingsReport,

      measured,
      diagnostics,
      deviations,
      measurements,
    }) => {
      const failures = measurements?.filter((m) => m.miss) ?? [];
      const crop = cropSize({ width, height });
      return {
        name,
        width,
        height,

        screenshot,
        report,
        coverageReport,
        findingsReport,

        measured,
        diagnostics,
        cropRatio: Math.max(360, crop.width) / crop.height,
        findings: failures.map((m, i) => ({ ...m, evidence: deviations[i]?.evidence })),
      };
    },
  );
}

// Runs in the local HTML file. Render page content and filenames as text only.
function startReport(runs: Runs, ranges: Ranges, failure?: { viewport: string; message: string }) {
  const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const make = <T extends keyof HTMLElementTagNameMap>(tag: T, text = "", cls = "") => {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = text;
    return el;
  };
  const link = (label: string, file: string) => {
    const a = make("a", label);
    a.href = "./" + encodeURIComponent(file);
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  };

  function icon(id: string) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS(svg.namespaceURI, "use");
    use.setAttribute("href", "#" + id);
    svg.setAttribute("aria-hidden", "true");
    svg.append(use);
    return svg;
  }
  const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const fmt = (n: number) => Number(n.toFixed(2)) + " px";
  const delta = (n: number) => (n > 0 ? "+" : "") + fmt(n);
  const count = (n: number, noun: string) => n + " " + noun + (n === 1 ? "" : "s");
  const theme = get("theme");
  function setLight(light: boolean) {
    document.documentElement.dataset.theme = light ? "light" : "dark";
    theme.title = "Switch to " + (light ? "dark" : "light") + " theme";
    theme.setAttribute("aria-label", theme.title);
    theme.replaceChildren(icon(light ? "moon" : "sun"));
  }
  let light = false;
  try {
    light = localStorage.getItem("gridlines-theme") === "light";
  } catch {
    /* Storage may be disabled for file URLs. */
  }
  setLight(light);
  theme.onclick = () => {
    light = !light;
    setLight(light);
    try {
      localStorage.setItem("gridlines-theme", light ? "light" : "dark");
    } catch {
      /* Session only. */
    }
  };
  if (failure) get("failure").textContent = failure.viewport + " · " + failure.message;
  const total = runs.reduce((sum, run) => sum + run.findings.length, 0);
  get("summary").append(
    make("span", count(total, "finding")),
    make("span", count(runs.length, "viewport")),
    make(
      "span",
      count(
        runs.reduce((sum, run) => sum + run.measured, 0),
        "check",
      ),
    ),
  );
  const files = get<HTMLDetailsElement>("files");
  if (!runs.length) {
    get("audit").hidden = files.hidden = true;
    return;
  }
  document.addEventListener("click", (e) => {
    if (!(e.target instanceof Element && e.target.closest("#files summary"))) files.open = false;
  });
  let current = runs.findIndex(
    (run) => run.findings.length || run.diagnostics.length || !run.measured,
  );
  if (current === -1) current = 0;
  const category = get<HTMLSelectElement>("category");
  const confidence = get<HTMLSelectElement>("confidence");
  const search = get<HTMLInputElement>("search");
  for (const value of new Set(
    runs.flatMap((v) => v.findings.map((f) => f.category ?? "alignment")),
  )) {
    category.add(new Option(capitalize(value), value));
  }
  const controls = runs.map((run, i) => {
    const button = make("button");
    button.append(icon(run.width < 600 ? "phone" : run.width < 1024 ? "tablet" : "desktop"));
    if (run.name !== "w" + run.width && run.name !== "default")
      button.append(make("span", capitalize(run.name), "device"));
    button.append(
      make("span", run.width + " px"),
      make("span", String(run.findings.length), "count"),
    );
    button.title = run.name + " · " + count(run.findings.length, "finding");
    button.onclick = () => {
      current = i;
      refresh();
    };
    get("widths").append(button);
    return button;
  });
  for (const range of ranges) {
    const item = make("details");
    const label = range.incomplete
      ? "Incomplete coverage"
      : range.appeared.length + " appeared · " + range.disappeared.length + " disappeared";
    item.append(make("summary", range.from + "–" + range.to + " px · " + label));
    for (const location of range.appeared) item.append(make("p", "+ " + location));
    for (const location of range.disappeared) item.append(make("p", "− " + location));
    get("ranges").append(item);
  }
  const detail = get("detail");
  const list = get("list");
  function preview(run: Runs[number], finding?: Runs[number]["findings"][number]) {
    const bar = make("div", "", "tools");
    const crop = make("button", "Close-up");
    const full = make("button", "Full viewport");
    const open = link("Open PNG", run.screenshot);
    open.append(icon("external"));
    if (finding?.evidence) bar.append(crop, full);
    else bar.append(make("span", "Full viewport"));
    bar.append(open);
    const stage = make("div", "", "stage");
    function display(close: boolean) {
      const file = close && finding?.evidence ? finding.evidence : run.screenshot;
      const picture = link("", file);
      picture.className = close ? "preview crop" : "preview";
      picture.title = "Open original PNG in a new tab";
      open.href = picture.href;
      crop.setAttribute("aria-pressed", String(close));
      full.setAttribute("aria-pressed", String(!close));
      const img = make("img");
      // The portable PNG has a caption above the capture. The inspector already shows these metrics.
      if (close) picture.style.setProperty("--ratio", String(run.cropRatio));
      img.alt = close
        ? "Annotated crop of " + finding?.location
        : "Viewport with measurement guides";
      img.onerror = () => {
        if (close) {
          display(false);
          crop.disabled = true;
        } else
          stage.replaceChildren(
            make("p", "Image unavailable. Keep the PNG files beside this report."),
          );
      };
      img.src = picture.href;
      picture.append(img);
      stage.replaceChildren(picture);
    }
    crop.onclick = () => display(true);
    full.onclick = () => display(false);
    display(Boolean(finding?.evidence));
    detail.append(bar, stage);
  }

  function inspect(run: Runs[number], finding: Runs[number]["findings"][number]) {
    const heading = make("h2");
    finding.location.split(" / ").forEach((part, i) => {
      if (i) heading.append(make("span", " / "));
      heading.append(part);
    });
    const basis = {
      rule: "Explicit rule",
      peers: "Peer comparison",
      css: "CSS",
      symmetry: "Symmetry",
      geometry: "Geometry",
      ink: "Visible ink",
    };
    const meta = make("div", "", "meta");
    meta.append(make("span", capitalize(finding.confidence ?? "low") + " confidence"));
    if (finding.basis) meta.append(make("span", basis[finding.basis]));
    if (finding.support)
      meta.append(
        make("span", finding.support.matching + " of " + finding.support.total + " match"),
      );
    const metrics = make("dl", "", "metrics");
    for (const [label, value] of [
      ["Measured", fmt(finding.measuredPx)],
      ["Expected", fmt(finding.expectedPx)],
      ["Difference", delta(finding.measuredPx - finding.expectedPx)],
    ] as const) {
      const cell = make("div");
      cell.append(make("dt", label), make("dd", value));
      metrics.append(cell);
    }
    detail.append(heading, meta, metrics);
    if (!finding.evidence && run.findingsReport) {
      detail.append(
        make(
          "p",
          "Outside the screenshot. Scroll the target into view and capture again.",
          "notice",
        ),
      );
    }
    if (finding.ambiguous)
      detail.append(
        make("p", "Repeated identity. Verify the same element before comparing runs.", "notice"),
      );
    preview(run, finding);
    if (finding.cause) detail.append(make("p", finding.cause, "cause"));
    const info = make("dl", "", "properties");
    function row(label: string, values: string[]) {
      const value = make("dd");
      for (const text of values) value.append(make("code", text));
      info.append(make("dt", label), value);
    }
    if (finding.token) row("Token", [finding.token]);
    if (finding.hints?.length) row("Computed CSS", finding.hints);
    if (info.childElementCount) detail.append(info);
  }

  function refresh() {
    const run = runs[current]!;
    controls.forEach((button, i) => button.setAttribute("aria-pressed", String(i === current)));
    const selected = controls[current]!;
    const widths = get("widths");
    const left = selected.offsetLeft - widths.offsetLeft;
    if (
      left < widths.scrollLeft ||
      left + selected.offsetWidth > widths.scrollLeft + widths.clientWidth
    ) {
      widths.scrollLeft = left;
    }
    get("workspace").classList.toggle("empty", !run.findings.length);
    get("dimensions").textContent = run.width + " × " + run.height + " px";
    const notes = [...run.diagnostics];
    if (!run.measured) notes.unshift("No measurements. Check target visibility and selectors.");
    get("warnings").replaceChildren(...notes.map((msg) => make("div", msg)));
    const links = get("links");
    links.replaceChildren(link("Measurements", run.report), link("Screenshot", run.screenshot));
    if (run.coverageReport) links.append(link("Coverage", run.coverageReport));
    if (run.findingsReport) links.append(link("Crop index", run.findingsReport));
    const priority = { high: 0, medium: 1, low: 2 };
    const query = search.value.trim().toLowerCase();
    const matches = run.findings
      .filter(
        (f) =>
          (!category.value || (f.category ?? "alignment") === category.value) &&
          (!confidence.value || (f.confidence ?? "low") === confidence.value) &&
          [f.location, f.token, f.basis, f.category, ...(f.hints ?? [])]
            .join(" ")
            .toLowerCase()
            .includes(query),
      )
      .sort((a, b) => priority[a.confidence ?? "low"] - priority[b.confidence ?? "low"]);
    get("results").textContent =
      (matches.length === run.findings.length ? "" : matches.length + " of ") +
      count(run.findings.length, "finding");
    get<HTMLButtonElement>("clear").disabled = !(
      category.value ||
      confidence.value ||
      search.value
    );
    list.replaceChildren();
    const jump = get<HTMLSelectElement>("jump");
    const previous = get<HTMLButtonElement>("prev");
    const next = get<HTMLButtonElement>("next");
    get("navigator").hidden = !matches.length;
    jump.replaceChildren();
    jump.onchange = () => show(jump.selectedIndex);
    previous.onclick = () => show(jump.selectedIndex - 1);
    next.onclick = () => show(jump.selectedIndex + 1);
    const buttons: HTMLButtonElement[] = [];
    function show(index: number) {
      const finding = matches[index];
      jump.selectedIndex = index;
      previous.disabled = index <= 0;
      next.disabled = index >= matches.length - 1;
      buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(index === i)));
      detail.replaceChildren();
      detail.scrollTop = 0;
      if (finding) inspect(run, finding);
      else {
        const title = run.findings.length
          ? "No matching findings"
          : !run.measured
            ? "No measurements"
            : "No deviations";
        detail.append(
          make("h2", title),
          make(
            "p",
            run.findings.length
              ? "Clear the filters to see all findings."
              : count(run.measured, "check") +
                  " at " +
                  run.width +
                  " px" +
                  (notes.length ? " · Review coverage." : ""),
            "meta",
          ),
        );
        preview(run);
      }
    }
    matches.forEach((f, i) => {
      const button = make("button", "", "finding");
      const header = make("span", "", "row");
      const kind = capitalize(f.category ?? "alignment");
      const difference = delta(f.measuredPx - f.expectedPx);
      header.append(make("span", kind), make("span", difference));
      button.append(header, make("span", f.location, "name"));
      const option = new Option(i + 1 + " / " + matches.length + " · " + kind + " " + difference);
      option.title = f.location;
      jump.add(option);
      button.onclick = () => show(i);
      button.onkeydown = (event) => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        const target = i + (event.key === "ArrowDown" ? 1 : -1);
        if (buttons[target]) {
          buttons[target].focus();
          show(target);
        }
      };
      buttons.push(button);
      list.append(button);
    });
    list.scrollTop = 0;
    list.scrollLeft = 0;
    show(0);
  }
  for (const control of [category, confidence, search]) control.oninput = refresh;
  get("clear").onclick = () => {
    category.value = "";
    confidence.value = "";
    search.value = "";
    refresh();
    search.focus();
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && files.open) {
      files.open = false;
      files.querySelector("summary")?.focus();
    }
    if (
      e.key === "/" &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      document.activeElement !== search &&
      search.offsetWidth
    ) {
      e.preventDefault();
      files.open = false;
      search.focus();
    }
  });
  refresh();
}

export function renderReport(
  viewports: ViewportReport[],
  ranges: Ranges,
  error?: { viewport: string; message: string },
) {
  const data = JSON.stringify([reportData(viewports), ranges, error]).replaceAll("<", "\\u003c");
  const css = readFileSync(new URL("../assets/report.css", import.meta.url), "utf8");
  const mark = readFileSync(new URL("../assets/logo-mark.svg", import.meta.url), "utf8");
  const favicon = readFileSync(new URL("../assets/logo-favicon.svg", import.meta.url)).toString(
    "base64",
  );
  const license = readFileSync(new URL("../assets/GeistMono-OFL.txt", import.meta.url), "utf8");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:; script-src 'unsafe-inline'; img-src 'self' file: data:">
<title>Gridlines · Layout audit</title>
<link rel="icon" type="image/svg+xml" sizes="any" href="data:image/svg+xml;base64,${favicon}">
<style>
/* ${license} */
@font-face{font-family:"Geist Mono";src:${fontSource()} format("woff2");font-weight:300;font-display:swap}
${css}
</style></head><body>
<svg class="symbols" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <symbol id="phone" viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18.5h2"/></symbol>
  <symbol id="tablet" viewBox="0 0 24 24"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M11 18.5h2"/></symbol>
  <symbol id="desktop" viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4m-4 0h8"/></symbol>
  <symbol id="external" viewBox="0 0 24 24"><path d="M5 19 19 5M6 5h13v13"/></symbol>
  <symbol id="sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/></symbol>
  <symbol id="moon" viewBox="0 0 24 24"><path d="M21 13a9 9 0 1 1-10-10 8 8 0 0 0 10 10Z"/></symbol>
</svg>
<header>
  <h1><span aria-hidden="true">${mark}</span>Gridlines</h1>
  <div id="summary"></div>
  <details id="files"><summary>Files <i></i></summary><nav id="links" aria-label="Viewport files"></nav></details>
  <button id="theme"></button>
</header>
<div id="failure" role="alert"></div>
<main id="audit">
  <div class="viewports"><nav id="widths" aria-label="Viewports"></nav><span id="dimensions"></span></div>
  <div id="ranges"></div><div id="warnings"></div>
  <div id="workspace">
    <aside aria-label="Findings">
      <div id="filters">
        <div class="row"><h2 id="results" aria-live="polite"></h2><button id="clear" disabled>Clear</button></div>
        <label class="search"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></svg>
          <input id="search" type="search" aria-label="Search findings" aria-keyshortcuts="/" placeholder="Search selector or CSS"><kbd>/</kbd>
        </label>
        <div class="selects">
          <label><select id="category" aria-label="Category"><option value="">Category</option></select><i></i></label>
          <label><select id="confidence" aria-label="Confidence"><option value="">Confidence</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select><i></i></label>
        </div>
      </div>
      <div id="list"></div>
      <div id="navigator">
        <button id="prev" aria-label="Previous finding"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button>
        <label><select id="jump" aria-label="Finding"></select><i></i></label>
        <button id="next" aria-label="Next finding"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>
      </div>
    </aside>
    <section id="detail" aria-label="Finding detail" aria-live="polite"></section>
  </div>
</main>
<script>(${startReport.toString()})(...${data})</script></body></html>`;
}
