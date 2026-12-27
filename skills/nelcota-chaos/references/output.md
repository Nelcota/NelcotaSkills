# Report format

`audit` writes `<out>/report.json` and prints the same JSON on stdout (or a
text summary with `--format text`). It is compact on purpose: empty fields
are left out, so an agent can read the whole report.

```json
{
  "v": 1,
  "tool": "nelcota-chaos",
  "target": "examples/saas/index.html",
  "seed": 1,
  "plan": { "target": "…", "routes": [""], "viewports": ["1280", "375"], "scenarios": ["baseline", "strings"], "seed": 1, "ignore": [] },
  "sum": { "critical": 1, "major": 2, "warning": 0, "groups": 3, "runs": 4, "errors": 0, "skipped": 0 },
  "groups": [
    {
      "id": "G3",
      "key": "flex-min-width|section.card > div.account > div",
      "kinds": ["collision", "page-overflow"],
      "sev": "critical",
      "n": 1,
      "els": ["section.card:nth-of-type(1) > div.account > div"],
      "cause": {
        "kind": "flex-min-width",
        "el": "section.card:nth-of-type(1) > div.account > div",
        "sig": "section.card > div.account > div",
        "prop": "min-width",
        "is": "auto",
        "rule": ".account > div",
        "at": "src/components/account-card.css:12",
        "fix": "min-width: 0 on this flex item (min-w-0), then let its text wrap (overflow-wrap: break-word)"
      },
      "metric": 118.6,
      "runs": ["strings@1280", "strings@375"],
      "new": true
    }
  ],
  "runs": [
    { "run": "baseline@375", "vp": "375x740", "sum": { "critical": 0, "major": 1, "warning": 0 }, "groups": ["G1"], "shot": ".chaos/before/baseline@375.png" },
    { "run": "media@375", "vp": "375x740", "sum": { "critical": 0, "major": 0, "warning": 0 }, "skipped": "the page loaded no images" }
  ]
}
```

## Groups

| Field | Meaning |
|---|---|
| `id` | `G1`, `G2`… in order of discovery. The same id is drawn on the screenshots |
| `key` | cause kind and element signature: stable across runs and re-audits, used by `compare` |
| `kinds` | the findings this cause produced (one cause can overflow the page and collide) |
| `sev` | the worst severity it had in any run |
| `n` | elements affected, at most, in one run |
| `els` | up to a few selectors of affected elements |
| `cause.kind` | the cause, explained with its fix in [anti-patterns.md](anti-patterns.md) |
| `cause.el` / `cause.sig` | the element that has the cause, and its signature |
| `cause.prop` / `cause.is` | the property and its computed value, or a measurement such as `2.5:1 #a3a3ad on #ffffff` |
| `cause.rule` / `cause.css` / `cause.at` | the CSS rule, the declaration as written and its `file:line`. Without `css`, nothing sets the property and `at` is where to add it |
| `cause.src` | the component file or name, from React (`_debugStack`), Vue, Svelte or `data-*` source attributes |
| `cause.fix` | the structural fix, one line |
| `metric` | how much: px over the edge, contrast ratio, CLS, writes sent |
| `note` | extra detail, such as `2 lines` |
| `runs` | where it shows, up to 6, with `more` counting the rest |
| `new` | the baseline of that page and viewport did not have it |

## Runs

One per route × viewport × scenario, named `<scenario>@<viewport>` (plus the
route when there are several). `sum` counts the groups in that run, `groups`
lists their ids, `shot` is the annotated 2x screenshot (written when the run
found something, or when the earlier report given to `--against` had one for
it). `error` means the run failed: it is never counted as a pass and sets
exit code 3. `skipped` gives the reason a scenario had nothing to break.
`capped` is `true` when the page had more than 8000 elements and the rest were
left unchecked (shown as `(capped at 8000 elements)` in `--format text`).
`notes` names what the first run saw and nothing read, such as iframes: audit
their addresses on their own.

## Screenshots

`<run>.png` is the page at 2x, up to four screens tall, with each group's
elements outlined in its severity color (critical red, major orange, warning
yellow), its id tag, and a legend with the run's counts. In the `overlays`
run, the first popup that was cut is open again for the shot.

`compare-<run>.png` (from `compare` or `--against`) puts the before and after
shots side by side, for the runs that changed, worst first, at most 12. A run
that found nothing before has no shot there: its before side is a
placeholder. Runs that failed or were skipped get no image.

A run name that holds characters a file name cannot (a route such as
`/users?tab=1`) has them replaced by `-` and gets a short hash of the full
name, so two routes never share a file: `baseline@375-users-tab-1-<hash>.png`.

## Comparison

`compare` and `--against` print the totals before → after with the number of
groups fixed, one line per run that changed, failed (`ERROR`) or was skipped
(`skipped (<reason>), not compared`), and one `REGRESSION` line per critical
or major group that is new or got worse (`(was warning)`). An earlier group
counts as fixed only when one of its runs was measured again; the rest are
counted as `not checked again`.

## Text format

`--format text` prints one block per group (severity, kinds, cause, css,
source, fix, runs), then one line per run that found something, errored or
was skipped, and a count of the runs that found nothing.
