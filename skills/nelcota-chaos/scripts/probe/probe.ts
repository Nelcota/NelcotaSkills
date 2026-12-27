// The probe's entry points. The CLI injects every probe and mutate file as one script and calls these through
// globalThis.__chaos; pasted into DevTools, __chaosProbe() measures the page as it is and draws the overlay.

import { densify, zoomText } from '../mutate/layout.ts'
import { mutateI18n, mutateStrings } from '../mutate/content.ts'
import { takePopupFindings } from '../mutate/popups.ts'
import { takeJumpFindings } from '../jumps/jumps.ts'
import { findClipping } from './clip.ts'
import { findCollisions } from './collide.ts'
import { findLowContrast } from './contrast.ts'
import { findSmallTargets, findWrappedControls } from './controls.ts'
import { elementBox, toPage } from './geometry.ts'
import { groupFindings, type Finding, type Mark } from './group.ts'
import { findBrokenImages, findRawValues, findSilentError, findStuckLoading } from './health.ts'
import { drawOverlay } from './overlay.ts'
import { findOverflow } from './overflow.ts'
import { findLayoutShift } from './shift.ts'
import { findSplitWords } from './split.ts'
import { findBlankEmptyStates, findWhiteScreen, takeSnapshot } from './states.ts'
import type { Check, DrawOptions, ExtraMark, MutateOptions, ProbeOptions, ProbeResult, RawGroup } from './types.ts'
import { readPage, type PageModel } from './walk.ts'

const probeState: { marks: Mark[]; causes: Map<string, Element> } = { marks: [], causes: new Map() }

type SyncCheck = (model: PageModel, options: ProbeOptions) => Finding[]

const findLayoutBreaks = (model: PageModel) => {
  const wrapped = findWrappedControls(model)
  const split = findSplitWords(
    model,
    wrapped.map((finding) => finding.el),
  )

  return [...findOverflow(model), ...findClipping(model), ...findCollisions(model), ...wrapped, ...split, ...findRawValues(model)]
}

const SYNC_CHECKS: Partial<Record<Check, SyncCheck>> = {
  layout: (model) => findLayoutBreaks(model),
  contrast: (model) => findLowContrast(model),
  targets: (model, options) => (options.touch ? findSmallTargets(model) : []),
  empty: (model, options) => (options.baseline === null ? [] : [...findBlankEmptyStates(model, options.baseline), ...findWhiteScreen(model)]),
  error: (model, options) => (options.baseline === null ? [] : [...findSilentError(model, options.baseline), ...findWhiteScreen(model)]),
  stuck: (model) => findStuckLoading(model),
}

const runChecks = async (model: PageModel, options: ProbeOptions) => {
  const findings = options.checks.flatMap((check) => SYNC_CHECKS[check]?.(model, options) ?? [])
  const images = options.checks.includes('images') ? await findBrokenImages(model) : []
  const shifts = options.checks.includes('shift') ? await findLayoutShift() : []

  return [...findings, ...images, ...takePopupFindings(), ...shifts]
}

// The baseline's snapshot comes from the same page model as its measurement, read before any check runs.
export const measureProbe = async (options: ProbeOptions): Promise<ProbeResult> => {
  const model = readPage(options.ignore)
  const snapshot = options.snapshot === true ? takeSnapshot(model) : null
  const { groups, marks, causes } = groupFindings(await runChecks(model, options))

  probeState.marks = marks
  probeState.causes = causes

  return { v: 1, groups, elements: model.elements.length, texts: model.texts.length, ...(model.capped ? { capped: true as const } : {}), ...(snapshot === null ? {} : { snapshot }) }
}

// What the last interaction made move, grouped like any measurement: the CLI asks after each one, before a reload.
export const groupJumps = (): RawGroup[] => {
  const { groups, causes } = groupFindings(takeJumpFindings())

  probeState.causes = causes

  return groups
}

const extraMarkOf = (extra: ExtraMark): Mark | null => {
  try {
    const el = document.querySelector(extra.selector)

    return el === null ? null : { key: extra.key, box: toPage(elementBox(el)), sev: extra.sev }
  } catch {
    return null
  }
}

export const drawMarks = (labels: Readonly<Record<string, string>>, title: string, options: DrawOptions = {}) => {
  const extra = (options.extra ?? []).flatMap((item) => extraMarkOf(item) ?? [])
  const all = [...probeState.marks, ...extra]

  drawOverlay(all, labels, title, options.counts)

  return all.length
}

export const causeByKey = (key: string) => probeState.causes.get(key) ?? null

const MUTATORS: Record<string, (options: MutateOptions) => number> = {
  strings: (options) => mutateStrings(options.seed, options.ignore),
  i18n: (options) => mutateI18n(options.seed, options.ignore),
  density: (options) => densify(options.ignore),
  zoom: (options) => zoomText(options.ignore),
}

export const mutatePage = (name: string, options: Partial<MutateOptions> = {}) =>
  MUTATORS[name]?.({ seed: options.seed ?? 1, ignore: options.ignore ?? [] }) ?? 0

const PHONE = 768

const defaultOptions = (): ProbeOptions => ({
  checks: ['layout', 'images', 'contrast', 'targets', 'shift'],
  ignore: [],
  touch: window.matchMedia('(pointer: coarse)').matches || window.innerWidth < PHONE,
  baseline: null,
})

// In the DevTools console: measure the page as it is, draw the overlay, return the groups with their ids.
export const runProbe = async (options: Partial<ProbeOptions> = {}): Promise<(RawGroup & { id: string })[]> => {
  const result = await measureProbe({ ...defaultOptions(), ...options })
  const groups = result.groups.map((group, index) => ({ ...group, id: `G${String(index + 1)}` }))

  drawMarks(Object.fromEntries(groups.map((group) => [group.key, group.id])), 'nelcota-chaos')

  return groups
}
