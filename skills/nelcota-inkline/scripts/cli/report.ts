// The two outputs: compact JSON for the agent (few tokens, worst first) and short text for people.

import type { Cluster, ProbeResult, Scale, Summary } from '../probe/types.ts'
import type { FailOn } from './args.ts'
import { isRecord } from '../kit/result.ts'

export type RunReport = {
  run: string
  vp: string
  scale: Scale
  sum: Summary
  clusters: Cluster[]
  // What was not measured, so a zero is never read as a pass it was not.
  notes?: string[]
  shot?: string
  error?: string
}

export type Total = { miss: number; warn: number; optical: number; clusters: number; errors: number }

export type Report = { v: 1; tool: 'inkline'; target: string; total: Total; runs: RunReport[] }

// A parsed report.json written by this tool.
const isStrings = (list: unknown) => Array.isArray(list) && list.every((entry) => typeof entry === 'string')

const isCause = (cause: unknown) => cause === null || (isRecord(cause) && typeof cause['sig'] === 'string' && typeof cause['prop'] === 'string')

const isCount = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

const hasCounts = (value: unknown, keys: string[]) => isRecord(value) && keys.every((key) => isCount(value[key]))

const hasText = (value: Record<string, unknown>, keys: string[]) => keys.every((key) => typeof value[key] === 'string')

const optionalText = (value: unknown) => value === undefined || typeof value === 'string'

const runHeader = (run: Record<string, unknown>) => hasText(run, ['run', 'vp']) && optionalText(run['shot']) && optionalText(run['error'])

const validItem = (item: unknown) => isRecord(item) && isStrings(item['els']) && isStrings(item['axes']) && typeof item['delta'] === 'number' && (item['sev'] === 'miss' || item['sev'] === 'warn' || item['sev'] === 'optical') && isCause(item['cause'])

const validRun = (run: unknown) => isRecord(run) && runHeader(run) && hasCounts(run['sum'], ['miss', 'warn', 'optical', 'clusters', 'ok', 'ambiguous']) && Array.isArray(run['clusters']) && run['clusters'].every(validItem)

const validRuns = (runs: unknown) => Array.isArray(runs) && runs.length > 0 && runs.every(validRun)

export const isReport = (value: unknown): value is Report => isRecord(value) && value['tool'] === 'inkline' && value['v'] === 1 && typeof value['target'] === 'string' && hasCounts(value['total'], ['miss', 'warn', 'optical', 'clusters', 'errors']) && validRuns(value['runs'])

export const runName = (scenario: string, breakpoint: string) => (scenario === 'default' ? breakpoint : `${scenario}@${breakpoint}`)

// A run name as it appears in a file name: two names that read the same here would overwrite each other's screenshot.
export const fileNameOf = (name: string) => name.replace(/[^\w@.-]+/g, '-')

export const toRunReport = (run: string, vp: string, result: ProbeResult): RunReport => ({ run, vp, scale: result.scale, sum: result.sum, clusters: result.clusters })

export const failedRun = (run: string, vp: string, error: string): RunReport => ({
  run,
  vp,
  scale: { base: null, src: 'none' },
  sum: { miss: 0, warn: 0, optical: 0, ok: 0, ambiguous: 0, clusters: 0 },
  clusters: [],
  error,
})

export const buildReport = (target: string, runs: RunReport[]): Report => ({
  v: 1,
  tool: 'inkline',
  target,
  total: {
    miss: runs.reduce((sum, run) => sum + run.sum.miss, 0),
    warn: runs.reduce((sum, run) => sum + run.sum.warn, 0),
    optical: runs.reduce((sum, run) => sum + run.sum.optical, 0),
    clusters: runs.reduce((sum, run) => sum + run.sum.clusters, 0),
    errors: runs.filter((run) => run.error !== undefined).length,
  },
  runs,
})

// Internal keys and empty fields cost tokens and say nothing.
const dropEmpty = (key: string, value: unknown) => (key === 'key' || value === null ? undefined : value)

export const toJson = (report: Report) => JSON.stringify(report, dropEmpty)

// toJson leaves out the empty fields, so put them back before anything reads them.
const restoreCluster = (cluster: unknown) => (isRecord(cluster) ? { cause: null, src: null, hint: null, key: -1, ...cluster } : cluster)

const restoreRun = (run: unknown) => {
  if (!isRecord(run) || !Array.isArray(run['clusters'])) return run


  return { ...run, clusters: run['clusters'].map(restoreCluster) }
}

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

// A report.json read back from disk, or null when the text is not valid JSON or not an inkline report.
export const fromJson = (text: string): Report | null => {
  const raw = parseJson(text)

  if (!isRecord(raw) || !Array.isArray(raw['runs'])) return null


  const restored: unknown = { ...raw, runs: raw['runs'].map(restoreRun) }

  return isReport(restored) ? restored : null
}

const signed = (value: number) => `${value > 0 ? '+' : ''}${String(value)}px`

type Cause = NonNullable<Cluster['cause']>

// The rule and declaration that set the culprit style, then its file and line.
const whereOf = (cause: Cause) => {
  const declared = cause.css ?? cause.prop
  const inline = cause.rule === 'style=""' ? `style="${declared}"` : `${cause.rule ?? ''} { ${declared} }`
  const rule = cause.rule === undefined ? '' : inline

  return [rule, cause.at ?? ''].filter((part) => part !== '').join(' ')
}

const flagsOf = (cause: Cause) => {
  const flags = [cause.partial === true ? 'partial' : '', cause.offScale === true ? 'off-scale' : '', cause.token ?? '']

  return flags.filter((flag) => flag !== '').join(', ')
}

const causeText = (cluster: Cluster) => {
  const { cause } = cluster

  if (cause === null) return cluster.hint ?? 'no single style explains it'


  const where = whereOf(cause)
  const flags = flagsOf(cause)

  // Preserve the browser's computed spelling while distinguishing it from the authored CSS.
  const computed = cause.is === 'flow-start' || cause.is === 'flow-end' ? 'computed ' : ''

  return `${cause.el} ${cause.prop}: ${computed}${cause.is} (peers ${cause.peers})${where === '' ? '' : ` ← ${where}`}${flags === '' ? '' : ` [${flags}]`}`
}

// With no cause, the hint already stands in its place.
const adviceOf = (cluster: Cluster) => (cluster.cause === null || cluster.hint === null ? '' : `\n     ${cluster.hint}`)

const clusterLine = (cluster: Cluster) =>
  `  ${cluster.id} ${cluster.sev.padEnd(7)} ${cluster.axes.join(',').padEnd(18)} ${signed(cluster.delta).padStart(8)}  ${String(cluster.n)}/${String(cluster.of)}  fix: ${cluster.fix}\n     ${causeText(cluster)}${adviceOf(cluster)}${cluster.src === null ? '' : `\n     src: ${cluster.src}`}`

const noteLines = (run: RunReport) => (run.notes ?? []).map((note) => `  note: ${note}`)

export const toText = (report: Report) => {
  const lines = [`inkline · ${report.target}`]

  for (const run of report.runs) {
    const head = `${run.run} ${run.vp}`

    if (run.error !== undefined) {
      lines.push(`${head}: error: ${run.error}`)

      continue
    }

    const capped = run.sum.capped === true ? ' · capped: narrow it with --scope' : ''

    lines.push(`${head}: ${String(run.sum.miss)} miss · ${String(run.sum.warn)} warn · ${String(run.sum.optical)} optical · ${String(run.sum.ok)} aligned${capped}`)

    if (run.sum.warn > 0 && !run.clusters.some((cluster) => cluster.sev === 'warn')) lines.push('  Individual warnings are grouped under the highest severity of their cluster.')

    if (run.scale.base !== null) lines.push(`  scale: ${String(run.scale.base)}px (${run.scale.src})`)

    lines.push(...run.clusters.map(clusterLine), ...noteLines(run))

    if (run.shot !== undefined) lines.push(`  shot: ${run.shot}`)
  }

  return lines.join('\n')
}

// 3 when the audit itself failed; 1 when deviations pass the chosen limit.
export const exitCodeOf = (report: Report, failOn: FailOn) => {
  if (report.total.errors > 0) return 3

  if (failOn === 'miss' && report.total.miss > 0) return 1

  if (failOn === 'warn' && report.total.miss + report.total.warn > 0) return 1


  return 0
}
