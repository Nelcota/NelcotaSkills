// Before and after: the metric diff per run, new clusters (regressions), and side-by-side screenshots.

import { closeSync, existsSync, openSync, readFileSync, readSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import type { Cluster, Summary } from '../probe/types.ts'
import { findBrowser, launchBrowser, listTargets, pickTarget } from '../kit/browser.ts'
import { connectCdp } from '../kit/cdp.ts'
import { openPage, type Page } from './page.ts'
import { fileNameOf, fromJson, type Report } from './report.ts'
import { fail, firstLine, ok, type Result } from '../kit/result.ts'

export type Diff = { run: string; before: Summary | null; after: Summary; added: Cluster[]; beforeShot: string | null; afterShot: string | null; error: string | null }

const GAP = 24

export const readReport = (dir: string): Result<Report> => {
  const file = join(dir, 'report.json')

  if (!existsSync(file)) return fail(`no report.json in ${dir}: run "audit --out ${dir}" first`)


  const report = fromJson(readFileSync(file, 'utf8'))

  return report === null ? fail(`${file} is not an inkline report`) : ok(report)
}

// A cluster is "the same" across runs when the same style on the same component causes it.
const identity = (cluster: Cluster) => (cluster.cause === null ? `${cluster.axes.join(',')}|${cluster.els[0] ?? ''}` : `${cluster.cause.sig}|${cluster.cause.prop}`)

// Clusters the earlier run did not have, and misses that were only a warn before: a fix that pushes a warned
// element further off made a new miss, even when the cluster is the same. A run with no earlier counterpart has
// nothing to compare.
const addedSince = (previous: Report['runs'][number] | undefined, clusters: Cluster[]) => {
  if (previous === undefined) return []


  const known = new Set(previous.clusters.map(identity))
  const knownMisses = new Set(previous.clusters.filter((cluster) => cluster.sev === 'miss').map(identity))

  const isNew = (cluster: Cluster) => !known.has(identity(cluster)) || (cluster.sev === 'miss' && !knownMisses.has(identity(cluster)))


  return clusters.filter((cluster) => cluster.sev !== 'optical' && isNew(cluster))
}

// A run that failed or is absent on either side measured nothing: its zero counts must never read as a fix.
const errorOf = (previous: Report['runs'][number] | undefined, run: Report['runs'][number]) => {
  if (run.error !== undefined) return `after: ${run.error}`

  if (previous === undefined) return 'not in the before report'

  if (previous.error !== undefined) return `before: ${previous.error}`

  if (previous.vp !== run.vp) return 'viewport dimensions changed'


  return null
}

const EMPTY: Summary = { miss: 0, warn: 0, optical: 0, ok: 0, ambiguous: 0, clusters: 0 }

// Runs of the baseline that the second audit did not repeat, such as a breakpoint left out.
const missingRuns = (before: Report, after: Report): Diff[] =>
  before.runs
    .filter((run) => !after.runs.some((candidate) => candidate.run === run.run))
    .map((run) => ({ run: run.run, before: run.sum, after: EMPTY, added: [], beforeShot: null, afterShot: null, error: 'not in the after report' }))

export const diffReports = (before: Report, after: Report): Diff[] => [
  ...after.runs.map((run) => {
    const previous = before.runs.find((candidate) => candidate.run === run.run)

    return {
      run: run.run,
      before: previous?.sum ?? null,
      after: run.sum,
      added: addedSince(previous, run.clusters),
      beforeShot: previous?.shot ?? null,
      afterShot: run.shot ?? null,
      error: errorOf(previous, run),
    }
  }),
  ...missingRuns(before, after),
]

const arrow = (name: keyof Summary, diff: Diff) => `${name} ${String(diff.before?.[name] ?? '?')} → ${String(diff.after[name])}`

const headline = (diff: Diff) => (diff.error === null ? `${diff.run}: ${arrow('miss', diff)} · ${arrow('warn', diff)} · ${arrow('optical', diff)}` : `${diff.run}: error: ${diff.error}`)

export const diffText = (diffs: Diff[]) =>
  diffs
    .flatMap((diff) => [
      headline(diff),
      ...diff.added.map((cluster) => `  new ${cluster.sev}: ${cluster.axes.join(',')} ${String(cluster.delta)}px at ${cluster.els[0] ?? '?'}`),
    ])
    .join('\n')

export const hasFailedRun = (diffs: Diff[]) => diffs.some((diff) => diff.error !== null)

// More misses than before, or a new miss anywhere, is a regression even when the total went down.
export const hasRegression = (diffs: Diff[]) => diffs.some((diff) => (diff.before !== null && diff.after.miss > diff.before.miss) || diff.added.some((cluster) => cluster.sev === 'miss'))

type ImageSize = { width: number; height: number }

// A PNG keeps its size in the IHDR chunk (bytes 16..24), right after the 8-byte signature.
const pngSize = (file: string): ImageSize => {
  const fd = openSync(file, 'r')
  const header = Buffer.alloc(24)

  try {
    readSync(fd, header, 0, 24, 0)
  } finally {
    closeSync(fd)
  }

  return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) }
}

type Side = { file: string; width: number; label: string }

const sideBySide = (before: Side, after: Side) => {
  const figure = (side: Side) =>
    `<figure style="margin:0"><figcaption style="margin:0 0 12px">${side.label}</figcaption><img src="${pathToFileURL(side.file).href}" style="display:block;width:${String(side.width / 2)}px;border-radius:8px"></figure>`

  return `document.body.style.cssText = 'margin:0;background:#0e0e10;color:#ededf2;font:600 16px system-ui,sans-serif';
document.body.innerHTML = ${JSON.stringify(`<div style="display:flex;gap:${String(GAP)}px;padding:${String(GAP)}px;align-items:flex-start">${figure(before)}${figure(after)}</div>`)};
Promise.all([...document.images].map((image) => image.decode()))`
}

const label = (name: string, summary: Summary | null) => (summary === null ? name : `${name} · ${String(summary.miss)} miss · ${String(summary.warn)} warn`)

// The empty page the shots are drawn on.
const CANVAS = 'compare-canvas.html'

// One side-by-side image. A missing or unreadable PNG is reported for its run and the others still compose.
const composeOne = async (page: Page, diff: Diff, outDir: string): Promise<string> => {
  const before = diff.beforeShot ?? ''
  const after = diff.afterShot ?? ''
  const file = join(outDir, `compare-${fileNameOf(diff.run)}.png`)

  try {
    const beforeSize = pngSize(before)
    const afterSize = pngSize(after)
    const totalWidth = Math.ceil((beforeSize.width + afterSize.width) / 2) + GAP * 3
    const maxHeight = Math.max(beforeSize.height, afterSize.height)
    const totalHeight = Math.ceil(maxHeight / 2) + GAP * 3 + 40

    await page.setViewport(totalWidth, totalHeight)
    await page.navigate(pathToFileURL(join(outDir, CANVAS)).href)
    await page.evaluate(sideBySide({ file: before, width: beforeSize.width, label: label('before', diff.before) }, { file: after, width: afterSize.width, label: label('after', diff.after) }))
    await page.screenshot(file, totalHeight)

    return `shot: ${file}`
  } catch (error) {
    return `shot ${diff.run}: not composed, ${firstLine(error)}`
  }
}

// Both shots load from disk as file URLs, so the page itself must be a file URL.
// Returns one line per screenshot pair: the image written, or why it was not.
export const composeShots = async (diffs: Diff[], outDir: string, browserPath: string | null): Promise<string[]> => {
  const pairs = diffs.filter((diff) => diff.beforeShot !== null && diff.afterShot !== null)
  const executable = findBrowser(browserPath)

  if (pairs.length === 0 || executable === null) return []


  const browser = await launchBrowser(executable, 'nelcota-inkline-')
  const lines: string[] = []

  writeFileSync(join(outDir, CANVAS), '<!doctype html>')

  try {
    const target = pickTarget(await listTargets(browser.http), null, null)

    if (target === null) return ['shots: the browser opened no tab']


    const cdp = await connectCdp(target.webSocketDebuggerUrl)
    const page = await openPage(cdp, 'audit')

    for (const diff of pairs) lines.push(await composeOne(page, diff, outDir))

    cdp.close()
  } finally {
    rmSync(join(outDir, CANVAS), { force: true })
    await browser.close()
  }

  return lines
}
