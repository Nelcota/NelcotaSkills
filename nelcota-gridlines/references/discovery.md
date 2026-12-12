# Automatic layout audits

Use [the runner setup](execution.md) when Playwright or Chromium is missing. Run these commands from the installed skill folder with `PW_DIR` pointing to the Playwright project. Keep the output local. The report contains page content and screenshots.

## Quick example

```sh
node ./scripts/audit.mts "$(node -p 'require("node:url").pathToFileURL("examples/card-gallery.html").href')" before --auto --sweep 390,640,768,1440 --refine --html
```

The [gallery](../examples/card-gallery.html) stacks at 640 px. The space between groups grows to 32 px at 641 px. The declared gap is 20 px and a 12 px margin accounts for the rest. Confirm the intended value with the project's spacing rule.

- `--auto` runs discovery and writes `gridlines.html` with screenshots, a manifest and the detailed JSON files. In a plan, `"auto": "#checkout"` scopes discovery to a subtree. Explicit rules still query the whole document. A viewport can set `"auto": false` to opt out.
- `--html` generates the interactive report and [annotated crops](execution.md#annotated-crops), including for a targeted run. Use `--evidence` for crops alone. Keep the HTML beside its PNG and JSON files. The report embeds [Geist Mono Light](../assets/GeistMono-OFL.txt) and works offline.
- Press `/` to search by element, token, basis or CSS property. Focus a finding and use ↑ or ↓ to inspect adjacent results. On small screens use the finding selector or arrows. Switch between **Close-up** and **Full viewport**. **Open PNG** opens the original image with the caption included for crops. **Files** lists the current viewport's measurements, screenshot and available indexes.
- `--sweep` takes two or more distinct comma-separated integer widths from 200 to 4000. It reuses single-viewport environment rules at a height of 900 CSS px. It writes the report, `transitions` in the manifest and a replayable `sweep-plan.json`. Use a named plan instead for different rules or heights per viewport.
- `--refine` bisects intervals where the sets of deviations differ, up to 32 additional captures. It skips intervals with missing measurements or diagnostics. Every capture loads a fresh page and repeats `--prep`, so avoid replaying side effects. A boundary is exact for the sampled state only when the endpoints are 1 px apart. A disappearing finding can reflect a hidden element. Inspect coverage before interpreting a transition.
- To verify a fix, run `node ./scripts/audit.mts http://localhost:3000 after --plan before/sweep-plan.json --html` with the original URL, theme and prep module. Then run `node ./scripts/compare.mts before/gridlines.json after/gridlines.json --fail-on-regression`. An independent second refinement can choose different widths.

## Targeted rules

Save this example as a JSON plan and adapt the selectors. The [runner](execution.md#responsive-plans-and-comparison) also accepts these rules per viewport.

```json
{
  "spacing": [{ "selector": ".cards", "column": "--space-5" }],
  "padding": [{ "selector": ".card", "left": "tw:4", "right": "tw:4", "top": 12 }],
  "repeat": [{ "selector": ".card", "part": ".card-title" }],
  "containers": ".toolbar",
  "optical": true,
  "viewports": {
    "phone": { "width": 390, "spacing": [{ "selector": ".cards", "row": "var(--space-3)" }] },
    "desktop": { "width": 1440 }
  }
}
```

- **Tokens.** Gap and padding targets accept nonnegative CSS pixels as numbers, custom property names like `--space-4` or `var(--space-4)`, and Tailwind multiples like `tw:3.5`. The latter multiplies the element's computed `--spacing` by 3.5. There is no assumed default scale. For a project without that property use its actual tokens or numeric targets. The resolver supports absolute CSS lengths, em, rem and compatible calculations. Missing, negative, percentage or unsupported lengths produce diagnostics. A rule is resolved separately on each matched element.
- **Padding.** Request one or more physical sides. The audit compares computed padding in CSS pixels. Automatic symmetry checks compare right with left and bottom with top. A targeted side suppresses the automatic symmetry suggestion on its axis.
- **Repeated components.** Use at least three visible peers. A `part` selector must match one visible descendant inside each component. The check compares padding and left and top offsets of corresponding parts relative to their component. Without `part`, it pairs direct in-flow children by position and shared structure. Discovery groups siblings by tag and their slot, role or first class. Split different variants into separate explicit rules.
- **Gaps.** Automatic checks look at grid and flex layouts and groups with at least four children. A strict majority of at least three sampled gaps establishes an inferred target. Otherwise a declared pixel gap can supply a low-confidence reference. Explicit rules take precedence per axis.
- **Optical alignment.** In discovery, SVG icons up to 64 px are checked for differences between artwork and box centers. For text on inferred guides, the probe estimates horizontal ink edges using canvas font metrics for a single compatible text fragment. Wrapping, transformed text or incompatible metrics fall back to range bounds. Set `optical: false` to use range bounds and skip artwork-center checks. Explicit alignment always uses border boxes.
- **Overflow.** Inspect horizontal scroll excess at the document or selected scope, clipping on either axis of hidden or clipped boxes, and intersections of visible in-flow siblings. Verify intentional cropping, stacked avatars, sticky elements and transforms visually. Scrollable child regions are allowed. Overlap is the smaller intersection dimension. Moving elements into a different group can leave a fix unverified.

## Interpreting confidence

Each check records a three-level confidence rating with a `basis`. The score describes the strength of the reference. It cannot decide whether a design choice was intentional.

| Confidence | Typical evidence |
|---|---|
| High | Explicit rules, measured page overflow, or a strong peer majority. |
| Medium | A smaller peer majority, a shared flex line, or intersecting sibling rectangles. |
| Low | Symmetry, optical differences, clipping, a declared CSS gap alone or weak alignment evidence. |

For peer findings, inspect `support.matching` and `support.total`. Review `hints` for computed margins, padding, transforms and layout properties. A `cause` explains a matching gap calculation. A computed value alone cannot identify the source declaration. Use the element and breakpoint to inspect the applicable CSS, then rerun after isolating the suspected property. Use explicit rules for CI when only confirmed design requirements should fail a build. `--strict` includes low-confidence findings.

## Live guides

Paste the output of `node ./scripts/probe.mts` into the page console. Use the same measurement options as in a plan, without viewport settings.

```js
const stop = window.__gridlinesLive({ auto: ".checkout" }, ({ reports }) => {
  console.table(reports.flatMap((r) => r.measurements.filter((m) => m.miss)));
});

// Stop listeners and remove the overlay when done.
stop();
```

The probe batches DOM mutations, scrolling, window resize and font loading into animation frames. Starting another session replaces the previous one. Call `window.__gridlinesStop?.()` to stop from another console command. For a single measurement without guides use `window.__gridlinesAudit({ auto: true, draw: false })`. Recheck a CSS-only animation once it settles.
