# Report fields

`audit` writes `<out>/report.json` and prints the same JSON on one line
(or a text summary with `--format text`). Empty fields are left out.

```json
{
  "v": 1,
  "tool": "inkline",
  "target": "http://localhost:5173",
  "total": { "miss": 12, "warn": 1, "optical": 1, "clusters": 7, "errors": 0 },
  "runs": [
    {
      "run": "desktop",
      "vp": "1440x900",
      "scale": { "base": 4, "src": "tokens" },
      "sum": { "miss": 12, "warn": 1, "optical": 1, "ok": 72, "ambiguous": 0, "clusters": 7 },
      "clusters": [
        {
          "id": "C4",
          "sev": "miss",
          "axes": ["icon-x", "label-x"],
          "delta": 3,
          "n": 1,
          "of": 11,
          "region": "body > div.app > aside.sidebar",
          "els": ["a.nav-item.is-active > span.nav-icon > svg", "li:nth-of-type(2) > a.nav-item.is-active > span.nav-label"],
          "cause": {
            "el": "ul:nth-of-type(1) > li:nth-of-type(2) > a.nav-item.is-active",
            "sig": "a.nav-item",
            "prop": "border-left-width",
            "is": "3px",
            "peers": "0px",
            "offScale": true,
            "rule": ".nav-item.is-active",
            "css": "border-left: 3px solid var(--accent)",
            "at": "src/styles/sidebar.css:90"
          },
          "fix": "component"
        }
      ],
      "shot": ".inkline/desktop.png"
    }
  ]
}
```

## Run

| Field | Meaning |
|---|---|
| `run` | `<scenario>@<breakpoint>`, or the breakpoint alone for the page as loaded |
| `vp` | Viewport |
| `scale.base` | Spacing step (8, 4 or 2) the fixes should use; null when none fits |
| `scale.src` | `tokens` (from `:root` variables), `--spacing` (Tailwind), `observed` (from the paddings and gaps in use) or `none` |
| `sum.ok` | Measurements on their line |
| `sum.ambiguous` | Groups with no majority, not judged |
| `sum.capped` | The page had more than 5000 icons and texts; the rest went unchecked. Narrow it with `--scope` |
| `shot` | 2x screenshot with the overlay: green lines are the truths, tags are cluster ids, red is miss, orange warn or optical |
| `notes` | What the run could not see: iframes, or a page drawn with CSS `zoom`; absent when nothing was left out |
| `error` | Set instead of clusters when the run failed: the page did not load or answered HTTP 400 or more, a scenario step failed, `--scope` matched nothing, or the page had no icon or text at all (blank, still loading, a login wall) |

## Cluster

| Field | Meaning |
|---|---|
| `id` | `C1`, `C2`... in priority order, matching the tags in the screenshot |
| `sev` | `miss`, `warn` or `optical` (the worst finding in it) |
| `axes` | The axes it moves |
| `delta` | Pixels off the truth, to the hundredth (the severity is judged on this value): positive is right or down |
| `n` | Instances moved by this cause (three table headers with the same padding: 3) |
| `of` | Size of the group they were measured in |
| `region` | Where the group is |
| `els` | Selectors of the moved elements |
| `cause` | Below; absent when no single style explains it |
| `fix` | `token`, `component`, `container` or `local` |
| `src` | Component and source file, when the page exposes it (React dev builds, Vue, Svelte, `data-component`, `data-testid`) |
| `hint` | Advice when there is no CSS cause, such as trimming text with `text-box`, or what is off when the words are on the line and the fill is not |

## Cause

| Field | Meaning |
|---|---|
| `el` | The element whose style differs (may be an ancestor of the moved element) |
| `sig` | Its tag and stable classes, the same across instances |
| `prop` | The computed property that differs, or `artwork` when the SVG drawing itself is off |
| `is` / `peers` | Its value here, and on the aligned reference |
| `partial` | No difference matches the delta exactly; this is the largest one |
| `offScale` | The value is not a multiple of `scale.base` |
| `rule` | The selector of the winning rule, or `style=""` for an inline style |
| `css` | The declaration as written, which may be a shorthand |
| `at` | File and line of that rule |
| `token` | The `var(--x)` behind the side that differs |

`rule`, `css`, `at` and `token` need the CLI (they come from the DevTools
protocol); the console snippet leaves them out. Computed values can read
differently from the source: Chromium reports `align-items: flex-start` as
`flow-start`, so trust `css` for what to edit.

## Text format

```
desktop 1440x900: 12 miss · 1 warn · 1 optical · 72 aligned
  C4 miss    icon-x,label-x           +3px  1/11  fix: component
     a.nav-item.is-active border-left-width: 3px (peers 0px) ← .nav-item.is-active { border-left: 3px solid var(--accent) } src/styles/sidebar.css:90 [off-scale]
```

## Exit codes

| Code | Meaning |
|---|---|
| 0 | Passed the failure level (`none` by default, so audits without a CI flag exit 0) |
| 1 | Misses (with `--fail-on-miss`) or misses or warns (with `--strict`); for `compare`, a new miss (a new cluster, or a warn that became a miss) |
| 2 | Bad flag, config or target: an unknown or malformed flag, flags that need each other (`--tab` without `--cdp`) or exclude each other (`--viewport` with `--breakpoint`), a selector the browser cannot parse |
| 3 | No browser, the page or tab could not be opened, or a run failed; for `compare`, a run failed or is missing on either side |
