// Side-by-side screenshots of the runs that changed, worst first. A run that found nothing in the earlier audit
// has no screenshot there: its regression still gets an image, with a placeholder on the before side.

import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import { findBrowser, launchBrowser, listTargets, pickTarget } from '../kit/browser.ts'
import { isClean, type Diff } from './compare.ts'
import { connectCdp } from '../kit/cdp.ts'
import { fileStem } from './names.ts'
import { openPage } from './page.ts'
import type { Sum } from './report.ts'

const GAP = 24
const LABEL_HEIGHT = 40
const PLACEHOLDER_HEIGHT = 240

// Enough side-by-side images to see the change, not one per run.
const MAX_COMPOSITES = 12

type Size = { width: number; height: number }

const pngSize = (file: string): Size => {
  const header = readFileSync(file).subarray(16, 24)

  return { width: header.readUInt32BE(0), height: header.readUInt32BE(4) }
}

const caption = (label: string) => `<figcaption style="margin:0 0 12px">${label}</figcaption>`

const imageFigure = (file: string, label: string) =>
  `<figure style="margin:0">${caption(label)}<img src="${pathToFileURL(file).href}" style="display:block;width:${String(pngSize(file).width / 2)}px;border-radius:8px"></figure>`

const placeholderFigure = (size: Size, label: string) =>
  `<figure style="margin:0">${caption(label)}<div style="box-sizing:border-box;width:${String(size.width / 2)}px;height:${String(PLACEHOLDER_HEIGHT)}px;display:grid;place-items:center;border:2px dashed #35353b;border-radius:8px;color:#9c9ca5">no screenshot: this run found nothing</div></figure>`

const sideBySide = (pair: ShotPair, labels: [string, string]) => {
  const before = pair.before === null ? placeholderFigure(pngSize(pair.after), labels[0]) : imageFigure(pair.before, labels[0])

  return `document.body.style.cssText = 'margin:0;background:#0e0e10;color:#ededf2;font:600 16px system-ui,sans-serif';
document.body.innerHTML = ${JSON.stringify(`<div style="display:flex;gap:${String(GAP)}px;padding:${String(GAP)}px;align-items:flex-start">${before}${imageFigure(pair.after, labels[1])}</div>`)};
Promise.all([...document.images].map((image) => image.decode()))`
}

const label = (name: string, sum: Sum | null) => (sum === null ? name : `${name} · critical ${String(sum.critical)} · major ${String(sum.major)} · warning ${String(sum.warning)}`)

const resolveShot = (shot: string | null, reportDir: string) => {
  if (shot === null) return null

  if (existsSync(shot)) return resolve(shot)


  const fallback = join(reportDir, basename(shot))

  return existsSync(fallback) ? resolve(fallback) : null
}

type ShotPair = { diff: Diff; before: string | null; after: string }

// The after shot is needed; a missing before shot means that run found nothing then. Skipped or failed runs were
// not measured again: no image says how they changed.
export const shotPairOf = (diff: Diff, dirs: { before: string; after: string }): ShotPair | null => {
  if (isClean(diff) || diff.error !== null || diff.skipped !== null) return null


  const after = resolveShot(diff.afterShot, dirs.after)

  return after === null ? null : { diff, before: resolveShot(diff.beforeShot, dirs.before), after }
}

const weightOf = (sum: Sum | null) => (sum === null ? 0 : sum.critical * 100 + sum.major * 10 + sum.warning)

const maxWeight = (diff: Diff) => Math.max(weightOf(diff.before), weightOf(diff.after))

// The empty page the shots are drawn on.
const CANVAS = 'compare-canvas.html'

const renderPair = async (page: Awaited<ReturnType<typeof openPage>>, pair: ShotPair, outDir: string) => {
  const after = pngSize(pair.after)
  const before = pair.before === null ? { width: after.width, height: PLACEHOLDER_HEIGHT * 2 } : pngSize(pair.before)
  const file = join(outDir, `compare-${fileStem(pair.diff.run)}.png`)
  const width = Math.ceil((before.width + after.width) / 2 + GAP * 3)
  const height = Math.ceil(Math.max(before.height, after.height) / 2 + GAP * 2 + LABEL_HEIGHT)

  await page.setViewport(width, height)
  await page.navigate(pathToFileURL(join(outDir, CANVAS)).href)
  await page.evaluate(sideBySide(pair, [label('before', pair.diff.before), label('after', pair.diff.after)]))
  await page.screenshot(file, Math.ceil(Math.max(before.height, after.height) + GAP * 4 + LABEL_HEIGHT * 2))

  return file
}

// Both shots load from disk as file URLs, so the page itself is a file URL too.
export const composeShots = async (diffs: readonly Diff[], dirs: { before: string; after: string }, browserPath: string | null): Promise<string[]> => {
  const pairs = diffs
    .flatMap((diff) => shotPairOf(diff, dirs) ?? [])
    .sort((a, b) => maxWeight(b.diff) - maxWeight(a.diff))
    .slice(0, MAX_COMPOSITES)
  const executable = findBrowser(browserPath)

  if (pairs.length === 0 || executable === null) return []


  const browser = await launchBrowser(executable, 'nelcota-chaos-')
  const written: string[] = []

  writeFileSync(join(dirs.after, CANVAS), '<!doctype html>')

  try {
    const target = pickTarget(await listTargets(browser.http), null, null)

    if (target === null) return []


    const cdp = await connectCdp(target.webSocketDebuggerUrl)
    const page = await openPage(cdp)

    for (const pair of pairs) written.push(await renderPair(page, pair, dirs.after))

    cdp.close()
  } finally {
    rmSync(join(dirs.after, CANVAS), { force: true })
    await browser.close()
  }

  return written
}
