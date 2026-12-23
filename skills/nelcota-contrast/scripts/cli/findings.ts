// From readings to findings: what fails, grouped by the declaration that causes it, each with a fix as a value.

import { blend, contrastRatio, shownRatio, toHex, type Rgb } from '../color/color.ts'
import { nearestPassing, scrimFor } from '../color/suggest.ts'
import type { Side } from '../probe/types.ts'
import type { Cause, CauseFinder } from './cause.ts'
import { localFix, placeFinder, type Spared } from './place.ts'
import { rules, type RuleName, type Severity } from './rules.ts'
import type { Measured } from './scan.ts'

export type Finding = {
  id: string
  rule: RuleName
  sev: Severity
  wcag: string
  n: number
  els: string[]
  ratio: number
  need: number
  fg: string
  bg: string[]
  cause: string | null
  fix: string
}

type PictureRead = NonNullable<Measured['picture']>

type Failure = { measured: Measured; rule: RuleName; sev: Severity; ratio: number; fg: Rgb; bg: Rgb; side: Side | null; cause: Cause | null; spared: Spared | null }

const MAX_ELS = 5
// Under this share of glyph pixels below the line, a failing patch is a stray pixel, not letters.
const PATCH_SHARE = 0.02
// Causes are looked up for this many failing elements at most; the rest share the cause of their color.
const MAX_LOOKUPS = 80

const textRule = (measured: Measured, varied: boolean): RuleName => {
  if (measured.kind === 'value') return 'field-text'

  if (measured.kind === 'placeholder' || measured.kind === 'icon') return measured.kind


  if (varied && measured.shadow === true) return 'text-shadow'


  return varied ? 'text-on-image' : 'text'
}

const edgeFailure = (measured: Measured): Failure | null => {
  const edge = measured.edge

  if (edge === null || edge.ratio >= measured.need) return null


  return { measured, rule: 'field-edge', sev: 'issue', ratio: edge.ratio, fg: edge.edge, bg: edge.around, side: edge.side, cause: null, spared: null }
}

// What this does under 3:1 cannot be made out at all: a black logo on a dark page.
const GONE = 1.5
// Decoration owes nobody contrast. It is mentioned only when there is nothing left to see.
const DECOR_GONE = 1.2

const decorSeverity = ({ info, ratio }: PictureRead): Severity | null => (info?.drawing !== true && ratio < DECOR_GONE ? 'warn' : null)

const pictureSeverity = (picture: PictureRead): Severity | null => {
  const { info, ratio } = picture

  if (info?.says !== true) return decorSeverity(picture)

  if (info.drawing) return 'warn'


  // A brand color may be pale by choice; the only thing in a control may not.
  return info.lone || ratio < GONE ? 'issue' : 'warn'
}

const pictureFailure = (measured: Measured, picture: PictureRead): Failure | null => {
  const sev = picture.ratio < measured.need ? pictureSeverity(picture) : null

  if (sev === null) return null


  const source = picture.info?.source ?? null
  const cause = source === null ? null : { decl: source, where: measured.sel, token: null }

  return { measured, rule: 'picture', sev, ratio: picture.ratio, fg: picture.ink, bg: picture.under, side: null, cause, spared: null }
}

const textFailure = (measured: Measured, text: NonNullable<Measured['text']>): Failure | null => {
  const fg = measured.paint === null ? text.ink : blend(measured.paint, text.background)
  const base = { measured, rule: textRule(measured, text.varied), fg, bg: text.background, side: null, cause: null, spared: null }

  if (text.worst < measured.need) return { ...base, sev: text.worst < measured.aa ? 'issue' : 'warn', ratio: text.worst }

  // On an image, a few letters on a light or dark patch while the rest passes: a warning with the worst of them.
  if (text.varied && text.below >= PATCH_SHARE) return { ...base, sev: 'warn', ratio: text.low }


  return null
}

export const failureOf = (measured: Measured): Failure | null => {
  if (measured.picture !== undefined) return pictureFailure(measured, measured.picture)

  if (measured.edge !== null) return edgeFailure(measured)


  return measured.text === null ? null : textFailure(measured, measured.text)
}

// Text faded by opacity is fixed at the opacity, whatever color the text has.
const fadeCause = (failure: Failure): Cause | null => {
  const fade = failure.measured.fade

  if (fade === null || failure.rule === 'field-edge') return null


  return { decl: `opacity: ${String(Math.round(fade.value * 100) / 100)}`, where: fade.sel, token: null }
}

const withCauses = async (failures: Failure[], finder: CauseFinder['find']) => {
  const byColor = new Map<string, Cause>()
  const out: Failure[] = []

  for (const [index, failure] of failures.entries()) {
    const color = `${failure.rule}|${toHex(failure.fg)}`
    const fade = fadeCause(failure)
    const cause = fade ?? failure.cause ?? (index < MAX_LOOKUPS ? await finder({ key: failure.measured.key, kind: failure.measured.kind, side: failure.side, pixel: failure.measured.paint === null }) : (byColor.get(color) ?? null))

    if (cause !== null && !byColor.has(color)) byColor.set(color, cause)

    out.push({ ...failure, cause })
  }

  return out
}

// One token read by several rules is one finding: the fix is one value that passes everywhere it is read.
const causeKey = (cause: Cause | null, fg: Rgb) => {
  if (cause === null) return toHex(fg)

  if (cause.token !== null) return `token ${cause.token}`


  return `${cause.decl}|${cause.where}`
}

const groupKey = (failure: Failure) => `${failure.rule}|${failure.spared === null ? '' : 'there'}|${String(failure.measured.need)}|${causeKey(failure.cause, failure.fg)}`

const causeText = (group: Failure[]) => {
  const places = [...new Set(group.flatMap((failure) => (failure.cause === null ? [] : [`${failure.cause.decl} in ${failure.cause.where}`])))]
  const [first] = places

  if (first === undefined) return null


  return places.length === 1 ? first : `${first}, and ${String(places.length - 1)} more rule${places.length > 2 ? 's' : ''} reading it`
}

const targetOf = (cause: Cause | null) => {
  if (cause === null || cause.decl.startsWith('opacity')) return 'the color'

  if (cause.decl.startsWith('background')) return 'the gradient stops'

  if (cause.token !== null) return cause.token


  return cause.decl.split(':')[0] ?? 'the color'
}

const colorFix = (group: Failure[], first: Failure) => {
  const backgrounds = group.map((failure) => failure.bg)
  const color = nearestPassing(first.fg, backgrounds, first.measured.need)

  if (color === null) return null


  const worst = Math.min(...backgrounds.map((background) => contrastRatio(color, background)))

  return `${targetOf(first.cause)} ${toHex(first.fg)} → ${toHex(color)} (${String(shownRatio(worst))}:1)`
}

const scrimFix = (group: Failure[], first: Failure) => {
  const backgrounds = group.flatMap((failure) => failure.measured.samples?.backgrounds ?? [])
  const scrim = scrimFor(first.fg, backgrounds, first.measured.need)

  if (scrim === null) return null


  const rgb = scrim.color === 'black' ? '0 0 0' : '255 255 255'

  return `a scrim of rgb(${rgb} / ${String(Math.round(scrim.alpha * 100))}%) between the image and the text reaches ${String(first.measured.need)}:1`
}

const FADE_HINT = 'Drop the opacity: it fades the text on every background. Mute it with a color that passes instead'

const fixOf = (group: Failure[], first: Failure) => {
  if (first.rule === 'text-shadow') return rules['text-shadow'].fix

  if (first.rule === 'picture') return fadeCause(first) === null ? rules.picture.fix : 'Drop the opacity: it fades the picture on every background'

  if (first.spared !== null) return localFix(group, first, first.spared)


  const value = first.rule === 'text-on-image' ? scrimFix(group, first) : colorFix(group, first)
  const hint = fadeCause(first) === null ? rules[first.rule].fix : FADE_HINT

  return value === null ? hint : `${value}. ${hint}`
}

// An image or a gradient is shown by its darkest and lightest ends, a flat background by its color.
const backgroundLabel = (failure: Failure) => {
  const text = failure.measured.text

  return text?.varied === true ? `${toHex(text.darkest)}…${toHex(text.lightest)}` : toHex(failure.bg)
}

const toFinding = (group: Failure[]): Finding | null => {
  const [first] = group

  if (first === undefined) return null


  const worst = group.reduce((low, failure) => (failure.ratio < low.ratio ? failure : low), first)

  return {
    id: '',
    rule: first.rule,
    sev: group.some((failure) => failure.sev === 'issue') ? 'issue' : 'warn',
    wcag: rules[first.rule].wcag,
    n: group.length,
    els: group.slice(0, MAX_ELS).map((failure) => failure.measured.sel),
    ratio: shownRatio(worst.ratio),
    need: first.measured.need,
    fg: toHex(worst.fg),
    bg: [...new Set(group.map(backgroundLabel))].slice(0, 3),
    cause: causeText(group),
    fix: fixOf(group, first),
  }
}

const SEVERITY_ORDER: Record<Severity, number> = { issue: 0, warn: 1 }

const byWeight = (first: Finding, second: Finding) => {
  const severity = SEVERITY_ORDER[first.sev] - SEVERITY_ORDER[second.sev]
  const rule = rules[first.rule].order - rules[second.rule].order

  if (severity !== 0) return severity


  return rule === 0 ? first.ratio - second.ratio : rule
}

const withPlaces = async (failures: Failure[], measured: Measured[], finder: CauseFinder['find']) => {
  const sparedBy = placeFinder(measured, finder)
  const out: Failure[] = []

  for (const failure of failures) out.push({ ...failure, spared: await sparedBy(failure) })

  return out
}

// paper: what the print audit found, put in its place among the others.
export const buildFindings = async (measured: Measured[], finder: CauseFinder['find'], paper: Finding[] = []) => {
  const caused = await withCauses(measured.flatMap((entry) => failureOf(entry) ?? []), finder)
  const failures = await withPlaces(caused, measured, finder)
  const groups = new Map<string, Failure[]>()

  for (const failure of failures) groups.set(groupKey(failure), [...(groups.get(groupKey(failure)) ?? []), failure])

  const built = [...groups.values()].flatMap((group) => {
    const finding = toFinding(group)

    return finding === null ? [] : [{ finding, failures: group }]
  })
  const printed = paper.map((finding): { finding: Finding; failures: Failure[] } => ({ finding, failures: [] }))
  const sorted = [...built, ...printed].toSorted((first, second) => byWeight(first.finding, second.finding)).map((entry, index) => ({ ...entry, finding: { ...entry.finding, id: `F${String(index + 1)}` } }))
  const marks = sorted.flatMap((entry) => entry.failures.map((failure) => ({ key: failure.measured.key, label: `${entry.finding.id} ${String(shownRatio(failure.ratio))}:1` })))

  return { findings: sorted.map((entry) => entry.finding), marks }
}

export type Summary = { issue: number; warn: number }

export const summarize = (findings: Finding[]): Summary => ({
  issue: findings.filter((finding) => finding.sev === 'issue').length,
  warn: findings.filter((finding) => finding.sev === 'warn').length,
})
