// The probe's entry: measure, check every axis, group by root cause, optionally draw the overlay.
// The CLI injects all probe files as one script that exposes globalThis.__inkline.

import { resetPeers } from './cause.ts'
import { runBoxChecks } from './checks-box.ts'
import { runTableTextChecks } from './checks-beside-table.ts'
import { isField, runControlChecks } from './checks-control.ts'
import { runHangChecks } from './checks-hang.ts'
import { runRowChecks } from './checks-row.ts'
import { columnSamples, runColumnChecks, trailingOf } from './checks-column.ts'
import { buildClusters, summarize } from './cluster.ts'
import { collect } from './items.ts'
import { drawOverlay, removeOverlay } from './overlay.ts'
import { detectScale } from './scale.ts'
import { resetMetrics } from './text.ts'
import type { CheckContext, CheckOutput, ProbeOptions, ProbeResult } from './types.ts'
import { resetRegions } from './walk.ts'

export const PROBE_DEFAULTS: ProbeOptions = { scope: 'body', ignore: [], subpixel: 0.75, miss: 2, window: 6, overlay: false }

// Elements get small numeric keys so findings stay serializable; culprits stay reachable by cluster id.
const registry = { keys: new WeakMap<Element, number>(), els: new Map<number, Element>(), culprits: new Map<string, Element>() }

const keyOf = (el: Element) => {
  const known = registry.keys.get(el)

  if (known !== undefined) return known


  const key = registry.els.size + 1

  registry.keys.set(el, key)
  registry.els.set(key, el)

  return key
}

// Keys and the memos of one measurement start empty: a page can change between runs (a menu opened, a theme switched).
const resetRegistry = () => {
  registry.keys = new WeakMap()
  registry.els.clear()
  registry.culprits.clear()
  resetRegions()
  resetPeers()
  resetMetrics()
}

export const culpritById = (id: string) => registry.culprits.get(id) ?? null

export const runProbe = (input: Partial<ProbeOptions> = {}): ProbeResult => {
  const options: ProbeOptions = { ...PROBE_DEFAULTS, ...input }

  removeOverlay()
  resetRegistry()

  const root = document.querySelector(options.scope)

  if (root === null) throw new Error(`--scope ${options.scope} matches nothing on this page`)

  const context: CheckContext = { options, scale: detectScale(root), keyOf }
  const collected = collect(root, options)
  const output: CheckOutput = { findings: [], ok: 0, ambiguous: 0, marks: [], guides: [] }

  const samples = columnSamples(collected.items, trailingOf(collected.rows))

  runColumnChecks(samples, context, output, collected.surfaces)
  runHangChecks(collected, context, output)
  runTableTextChecks(samples, context, output)
  runRowChecks(collected.rows, collected.items, context, output)
  runControlChecks(collected.fields.filter(isField), context, output)
  runBoxChecks(collected.boxes, context, output)

  const { clusters, labels } = buildClusters(output.findings)

  for (const cluster of clusters) {
    const el = registry.els.get(cluster.key)

    if (el !== undefined) registry.culprits.set(cluster.id, el)
  }

  const sum = summarize(output, clusters, collected.capped)

  if (options.overlay) drawOverlay(output, labels, sum)


  return { v: 1, scale: context.scale, sum, clusters, items: collected.items.length }
}
