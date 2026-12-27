// Types shared by the probe, the mutators and the CLI. Types only: nothing here reaches the page.

export type Severity = 'critical' | 'major' | 'warning'

export type Box = { l: number; t: number; r: number; b: number }

export type FindingKind =
  | 'page-overflow'
  | 'masked-overflow'
  | 'clipped-text'
  | 'truncated-critical'
  | 'clipped-overlay'
  | 'collision'
  | 'wrapped-control'
  | 'split-word'
  | 'broken-image'
  | 'blank-empty-state'
  | 'white-screen'
  | 'silent-error'
  | 'stuck-loading'
  | 'bad-text'
  | 'double-submit'
  | 'small-target'
  | 'low-contrast'
  | 'layout-shift'
  | 'jump'
  | 'runtime-error'
  | 'hydration'
  | 'console-error'

export type CauseKind =
  | 'flex-min-width'
  | 'grid-track-min'
  | 'no-wrap-row'
  | 'unbreakable-text'
  | 'nowrap-text'
  | 'fixed-width'
  | 'wide-content'
  | 'offscreen-position'
  | 'fixed-height'
  | 'max-height-clip'
  | 'clip-without-ellipsis'
  | 'critical-truncated'
  | 'ancestor-clip'
  | 'overlap'
  | 'wrapping-control'
  | 'breakable-word'
  | 'squeezed-affix'
  | 'no-image-fallback'
  | 'no-empty-state'
  | 'no-error-state'
  | 'endless-loading'
  | 'blank-screen'
  | 'raw-value'
  | 'no-submit-lock'
  | 'small-target'
  | 'low-contrast'
  | 'contrast-review'
  | 'unreserved-space'
  | 'unsized-media'
  | 'font-swap'
  | 'late-message'
  | 'label-size'
  | 'state-size'
  | 'digit-size'
  | 'content-collapse'
  | 'scroll-lock'
  | 'masked-overflow'
  | 'uncaught-error'
  | 'hydration-mismatch'
  | 'logged-error'

// The cause as the report shows it. rule, css and at are added by the CLI, which can read the CSS rules.
export type Cause = {
  kind: CauseKind
  el: string
  sig: string
  prop?: string
  is?: string
  fix: string
  src?: string
  rule?: string
  css?: string
  at?: string
}

// One root cause in one run: every finding it explains, however many elements.
export type RawGroup = {
  key: string
  kinds: FindingKind[]
  sev: Severity
  n: number
  els: string[]
  cause: Cause
  metric?: number
  note?: string
}

export type Check = 'layout' | 'contrast' | 'targets' | 'empty' | 'error' | 'stuck' | 'shift' | 'images'

export type Collection = { sel: string; section: string; texts: string[] }

// What the page looked like before any chaos, so later runs can tell new feedback from old text. The texts are
// keys (textKey in states.ts): short texts as they are, long ones by length and hash, every one of them.
export type Snapshot = { texts: string[]; collections: Collection[] }

export type ProbeOptions = {
  checks: Check[]
  ignore: string[]
  touch: boolean
  baseline: Snapshot | null
  // Also return what the page shows, for the runs that will be compared with it.
  snapshot?: boolean
}

export type ProbeResult = {
  v: 1
  groups: RawGroup[]
  elements: number
  texts: number
  capped?: true
  snapshot?: Snapshot
}

export type MutateOptions = { seed: number; ignore: string[] }

export type ExtraMark = { key: string; sev: Severity; selector: string }

export type DrawOptions = { counts?: Record<Severity, number>; extra?: ExtraMark[] }

export type Point = { x: number; y: number }
