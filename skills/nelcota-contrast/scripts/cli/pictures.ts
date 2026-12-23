// The captures a picture needs, beside the pair every screen gets, and the pictures read from them.

import { NON_TEXT_NEED } from '../color/color.ts'
import { isStill, readPicture, type Looks } from '../color/picture.ts'
import { decodePng, type Image } from '../color/png.ts'
import type { Seen } from '../probe/types.ts'
import type { Page } from './page.ts'
import type { Measured } from './scan.ts'

const LOOKS = ['hidden', 'black', 'white'] as const

const captureLook = async (page: Page, keys: string, look: (typeof LOOKS)[number]) => {
  await page.evaluate(`globalThis.__contrast.lookLike(${keys}, ${JSON.stringify(look)})`)
  await page.frame()

  return decodePng(await page.capture())
}

// real is the screen with its words hidden: a title over a photo is not part of the photo.
const looksOf = async (page: Page, batch: Seen[], real: Image): Promise<Looks> => {
  const keys = JSON.stringify(batch.map((entry) => entry.key))
  const hidden = await captureLook(page, keys, 'hidden')
  const black = await captureLook(page, keys, 'black')
  const white = await captureLook(page, keys, 'white')

  await page.evaluate('globalThis.__contrast.unlook()')

  return { real, hidden, black, white }
}

const measuredOf = (entry: Seen, looks: Looks): Measured | null => {
  const [box] = entry.boxes
  const picture = box === undefined ? null : readPicture(looks, box, NON_TEXT_NEED)

  if (picture === null) return null


  return { key: entry.key, kind: 'picture', sel: entry.sel, need: NON_TEXT_NEED, aa: NON_TEXT_NEED, paint: null, fade: entry.fade, samples: null, text: null, edge: null, picture: { ...picture, info: entry.picture } }
}

// A carousel that moves between two captures shows a picture where there is none: a failure has to hold still.
const settled = async (page: Page, batch: Seen[], real: Image, measured: Measured[]) => {
  const failing = new Set(measured.flatMap((entry) => (entry.picture !== undefined && entry.picture.ratio < entry.need ? [entry.key] : [])))

  if (failing.size === 0) return measured


  await page.frame()

  const again = decodePng(await page.capture())
  const moved = new Set(batch.flatMap((entry) => (failing.has(entry.key) && !entry.boxes.every((box) => isStill(real, again, box)) ? [entry.key] : [])))

  return measured.filter((entry) => !moved.has(entry.key))
}

export type PicturesRead = { measured: Measured[]; blank: number[] }

// Pictures that share an area, as a logo over a photo does, are hidden one at a time.
export const readPictures = async (page: Page, batches: Seen[][], real: Image): Promise<PicturesRead> => {
  const out: PicturesRead = { measured: [], blank: [] }

  if (batches.length === 0) return out


  await page.evaluate('globalThis.__contrast.bare()')

  for (const batch of batches) {
    const looks = await looksOf(page, batch, real)

    const read = batch.map((entry) => ({ key: entry.key, measured: measuredOf(entry, looks) }))

    out.blank.push(...read.flatMap((entry) => (entry.measured === null ? [entry.key] : [])))
    out.measured.push(...(await settled(page, batch, real, read.flatMap((entry) => entry.measured ?? []))))
  }

  await page.evaluate('globalThis.__contrast.unbare()')
  await page.frame()

  return out
}
