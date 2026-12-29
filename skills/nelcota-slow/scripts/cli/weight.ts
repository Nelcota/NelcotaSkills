// What the page costs on a weak connection: how long until there is something to read, which pictures are far larger
// than they are drawn, and which files hold everything else back.

import { isRecord } from '../kit/result.ts'
import { SHARED } from './signs.ts'
import { sleep, type Tab } from './tab.ts'
import { look, miss, pass, type Verdict } from './verdict.ts'
import { enter, type Normal, type World } from './world.ts'

const KB = 1024
const HEAVY = 100 * KB
// Twice the drawn size is right for sharp screens; past three times nobody sees the difference.
const TOO_LARGE = 3
// A phone with one bar: about 500 kbit/s, 400 ms there and back.
const WEAK = { offline: false, latency: 400, downloadThroughput: 62_500, uploadThroughput: 31_250 }
const PATIENCE = 10_000
const WITHOUT = 5000
const MAX_BLOCKERS = 3

type Picture = { src: string; drawn: number; natural: number }

export type Weight = { total: number; pictures: Array<Picture & { size: number }>; blockers: Array<{ url: string; size: number }> }

const PICTURES = `(() => {
  ${SHARED}
  return deep('img').filter((image) => isDrawn(image) && image.naturalWidth > 0).map((image) => ({ src: image.currentSrc, drawn: Math.round(image.getBoundingClientRect().width), natural: image.naturalWidth }))
})()`

const BLOCKERS = `performance.getEntriesByType('resource').filter((entry) => entry.initiatorType === 'script' && entry.renderBlockingStatus === 'blocking').map((entry) => entry.name)`

const isPicture = (value: unknown): value is Picture => isRecord(value) && typeof value['src'] === 'string' && typeof value['drawn'] === 'number' && typeof value['natural'] === 'number'

const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

const kb = (size: number) => (size >= KB * KB ? `${(size / KB / KB).toFixed(1)} MB` : `${String(Math.round(size / KB))} KB`)

const nameOf = (url: string) => (URL.canParse(url) ? new URL(url).pathname : url)

const watchSizes = (tab: Tab) => {
  const urls = new Map<string, string>()
  const sizes = new Map<string, number>()

  tab.on('Network.requestWillBeSent', (params) => {
    if (isRecord(params) && isRecord(params['request'])) urls.set(String(params['requestId']), String(params['request']['url']))
  })
  tab.on('Network.loadingFinished', (params) => {
    const url = isRecord(params) ? urls.get(String(params['requestId'])) : undefined

    if (isRecord(params) && url !== undefined) sizes.set(url, (sizes.get(url) ?? 0) + Number(params['encodedDataLength']))
  })

  return sizes
}

export const weigh = async (tab: Tab, world: World): Promise<Weight> => {
  const sizes = watchSizes(tab)

  await enter(tab, world)
  await tab.calm()

  const pictures = listOf(await tab.evaluate(PICTURES)).filter(isPicture)
  const blockers = listOf(await tab.evaluate(BLOCKERS)).map(String)

  return {
    total: [...sizes.values()].reduce((sum, size) => sum + size, 0),
    pictures: pictures.map((picture) => ({ ...picture, size: sizes.get(picture.src) ?? 0 })),
    blockers: blockers.map((url) => ({ url, size: sizes.get(url) ?? 0 })).slice(0, MAX_BLOCKERS),
  }
}

export const judgePictures = ({ pictures }: Weight): Verdict => {
  const heavy = pictures.filter((picture) => picture.size > HEAVY && picture.natural > picture.drawn * TOO_LARGE)
  const files = new Map(heavy.map((picture) => [picture.src, picture.size]))
  const [worst] = heavy.toSorted((a, b) => b.size - a.size)

  if (worst === undefined) return pass()


  return miss(`${String(files.size)} picture${files.size === 1 ? '' : 's'} far larger than drawn, ${kb([...files.values()].reduce((sum, size) => sum + size, 0))} in all: ${nameOf(worst.src)} is ${String(worst.natural)} px wide and shows at ${String(worst.drawn)} px`)
}

// The rows, or any text at all: the first thing worth waiting for.
const arrives = (tab: Tab, { loaded }: Normal, limit: number) => tab.until((shown) => (loaded.rows.length > 0 ? shown.rows.length > 0 : shown.lines.length > 0), limit)

const isThere = (shown: { rows: string[]; lines: string[] }, { loaded }: Normal) => (loaded.rows.length > 0 ? shown.rows.length > 0 : shown.lines.length > 0)

export const tryWeak = async (tab: Tab, world: World, normal: Normal, total: number): Promise<Verdict> => {
  await tab.send('Network.emulateNetworkConditions', WEAK)

  const start = Date.now()

  // Navigated by hand: the load event waits for every picture, and the person does not.
  await tab.send('Page.navigate', { url: world.url })

  if (world.plan.steps.length > 0) await enter(tab, world)

  const what = normal.loaded.rows.length > 0 ? 'the rows' : 'the first text'
  const isIn = isThere(await arrives(tab, normal, PATIENCE), normal)
  const took = ((Date.now() - start) / 1000).toFixed(1)

  return isIn ? pass(`${what} in ${took} s, ${kb(total)} in all`) : miss(`after ${took} s on a phone with one bar ${what} are not there yet; the page loads ${kb(total)} in all`)
}

// One file that never comes: is there anything to read without it?
export const tryBlocker = async (tab: Tab, world: World, normal: Normal, blocker: Weight['blockers'][number]): Promise<Verdict> => {
  tab.network.decide((asked) => (asked.url === blocker.url ? 'never' : 'pass'))
  await tab.send('Page.navigate', { url: world.url })
  await sleep(100)

  if (isThere(await arrives(tab, normal, WITHOUT), normal)) return pass()


  return look(`nothing shows until ${nameOf(blocker.url)} arrives (${kb(blocker.size)}): if the first screen does not need it, load it when it is used, or with defer`)
}

