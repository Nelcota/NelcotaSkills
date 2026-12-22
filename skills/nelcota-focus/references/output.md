# Output

`audit` writes `<out>/report.json` and prints the same report: compact JSON by
default, or text with `--format text`.

```json
{
  "v": 1,
  "tool": "nelcota-focus",
  "target": "examples/broken.html",
  "asked": { "scope": "body", "maxStops": 200, "openers": true, "opener": [], "activate": true },
  "total": { "issue": 24, "warn": 6, "errors": 0 },
  "runs": [
    {
      "run": "desktop",
      "vp": "1280x800",
      "stops": 22,
      "ending": "complete",
      "sum": { "issue": 12, "warn": 3 },
      "findings": [
        {
          "id": "F1",
          "rule": "no-ring",
          "sev": "issue",
          "wcag": "2.4.7",
          "n": 12,
          "els": ["body > header.topbar > a", "…"],
          "cause": ":focus { outline: none } in inline <style>",
          "fix": "Draw the ring on :focus-visible …"
        }
      ],
      "shot": ".focus/desktop.png"
    }
  ]
}
```

| Field | |
|---|---|
| `asked` | the options that change what is measured; `compare` needs them equal. `removal` holds `--remove`, `--setup` and `--confirm` when used |
| `run` | the viewport name: `desktop`, `narrow`, or `WxH` for `--viewport` |
| `stops` | how many tab stops the walk followed |
| `ending` | `complete`, `trap`, `stuck`, `cap` (reached `--max-stops`) or `error` |
| `untried` | hand-made controls past the limit, whose keys were not pressed; absent when none |
| `removers` | controls that look like they remove an item, named and not pressed; absent when none, or with `--remove` |
| `unproven` | removals asked for with `--remove` that could not be made, and why; absent when none |
| `sum` | findings per severity in this run |
| `findings[].id` | `F1`, `F2`… in order: issues first, then by rule, then by size |
| `findings[].rule` | the check; see [checks.md](checks.md) |
| `findings[].sev` | `issue` breaks keyboard use; `warn` should be fixed |
| `findings[].wcag` | the WCAG criterion it fails; absent on an APG rule |
| `findings[].apg` | `true` when the rule is an ARIA Authoring Practice, not a WCAG requirement |
| `findings[].n` | how many elements share this cause; `els` lists up to five |
| `findings[].cause` | what to change, when one was found; absent otherwise |
| `findings[].fix` | the native fix for the rule |
| `shot` | the page with the tab order drawn: numbered stops, pink where flagged |
| `notes` | what was not judged: iframes, and stops the page replaced while they had focus; absent when nothing was left out |
| `error` | the run failed and measured nothing: fix this first |

Findings with the same rule and the same cause are one finding. Without a
cause, each element is its own finding.

`compare <before> <after>` prints, per run:

```
desktop: issue 12 → 0 · warn 3 → 0
  new issue no-ring: #save
```

A run on one side only prints `inconclusive: not in the after report`, and
audits with other options print which one differs.

Exit codes: 0 pass, 1 findings over `--fail-on` (or, for `compare`, a finding
the fix created or a warning that became an issue), 2 usage error or a report
that is not whole, 3 browser or page error, a removal that was not proven, or an
inconclusive `compare`.
