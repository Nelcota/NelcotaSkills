# React and JSX

## Check what renders

Inspect rendered children and visible text. For a nonnegative count where zero hides the badge, compare the two expressions.

```tsx
<div>{count && <Badge />}</div>
<div>{count > 0 && <Badge />}</div>
```

At zero the first renders a text node containing 0. The second hides the badge. Verify a positive count still shows it. If zero is meaningful content, render that value deliberately. For nullable counts, narrow before comparing. For array length, prefer `items.length > 0` when the array is available. An empty array itself is truthy.

## Distinguish missing data from UI state

- Trace the initial render, a successful empty result, populated content, refresh with previous data, failure and reset. A default like `data ?? []` can make a pending or failed request look like a successful empty list. Use the existing status or a discriminated state when the UI must distinguish them.
- Prop defaults in destructuring apply to omitted props and undefined. Explicit null survives. Check whether a child should hide, clear or show a placeholder. Use an explicit comparison if false or zero is valid.
- For controlled input values, keep a stable string or boolean at the view boundary. For example, `value={name ?? ""}` can be appropriate for display while the submit handler still distinguishes untouched and cleared fields. Keep numeric draft text such as `""` separate until parsing. Test typing 0, clearing, saving and reopening.
- A ref can be null before mount or after unmount. Verify the lifetime of each use, especially after an await. A skipped optional callback is safe only when its effect is optional.

For the matrix, compare rendered output or DOM assertions and submitted values. Include the absence of unintended writes. A type check alone cannot detect a stray numeric child.
