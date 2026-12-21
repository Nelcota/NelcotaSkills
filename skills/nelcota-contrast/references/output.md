# Output

`audit` writes `<out>/report.json` and prints the same report: compact JSON by
default, or text with `--format text`.

```json
{
  "v": 1,
  "tool": "nelcota-contrast",
  "target": "examples/broken.html",
  "level": "aa",
  "total": { "issue": 34, "warn": 0, "errors": 0 },
  "runs": [
    {
      "run": "desktop",
      "vp": "1280x800",
      "scheme": "light",
      "checked": 29,
      "unseen": 0,
      "screens": 2,
      "sum": { "issue": 9, "warn": 0 },
      "findings": [
        {
          "id": "F3",
          "rule": "text",
          "sev": "issue",
          "wcag": "1.4.3",
          "n": 5,
          "els": ["body > main > p.intro", "…"],
          "ratio": 2.39,
          "need": 4.5,
          "fg": "#a1a1aa",
          "bg": ["#ffffff", "#f7f7f8"],
          "cause": "color: var(--text-muted) in .intro in inline <style>:46, and 2 more rules reading it",
          "fix": "--text-muted #a1a1aa → #707078 (4.58:1). Change it where it is defined …"
        }
      ],
      "shot": ".contrast/before/desktop.png"
    }
  ]
}
```

| Field | |
|---|---|
| `level` | `aa` or `aaa`, from `--level` |
| `run` | the viewport name (`desktop`, `narrow`, or `WxH`), with `-dark` for the dark scheme |
| `scheme` | `light` or `dark` |
| `checked` | elements read: texts, field texts, icons, field edges |
| `unseen` | elements in view that left no ink: something opaque covers them |
| `screens` | screens scrolled through |
| `same` | `true` when the dark run looked like light and was skipped |
| `sum` | findings per severity in this run |
| `findings[].id` | `F1`, `F2`… in order: issues first, then by rule, then by ratio |
| `findings[].rule` | the check; see [checks.md](checks.md) |
| `findings[].sev` | `issue` fails WCAG; `warn` fails only AAA, or a few letters over an image |
| `findings[].ratio` | the worst ratio in the group, cut to two decimals; over an image, its hardest tenth |
| `findings[].need` | the ratio it needs |
| `findings[].fg` | the color the text or icon is seen in |
| `findings[].bg` | the backgrounds, up to three; `#dark…#light` for an image or gradient |
| `findings[].n` | how many elements share this cause; `els` lists up to five |
| `findings[].cause` | the winning declaration and where it is; absent when none was found |
| `findings[].fix` | the value to set, then how to apply it |
| `shot` | the page with every failing element outlined, tagged with its id and ratio |
| `error` | the run failed and measured nothing: fix this first |

`compare <before> <after>` prints one line per run and every finding the
change created:

```
desktop: issue 9 → 0 · warn 0 → 0
desktop-dark: issue 8 → 0 · warn 0 → 0
```

Exit codes: 0 pass, 1 findings over `--fail-on` (or a new finding in
`compare`), 2 usage error, 3 browser or page error.
