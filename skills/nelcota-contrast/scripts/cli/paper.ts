// The page as a printer gets it. A theme set by a class or an attribute goes to the paper with its light text, and
// the dark background it needs stays behind. One that follows the system does not: browsers print it in light.

import { blend, contrastRatio, shownRatio, textNeed, toHex, type Level, type Rgb } from '../color/color.ts'
import { isRecord } from '../kit/result.ts'
import type { Printed } from '../probe/types.ts'
import { causeFinder, type Cause } from './cause.ts'
import type { Finding } from './findings.ts'
import type { Page, Scheme } from './page.ts'
import { rules } from './rules.ts'

type Sheet = Rgb & { a: number }

type Pale = { text: Printed; fg: Rgb; bg: Rgb; ratio: number; need: number }

const PAPER: Rgb = { r: 255, g: 255, b: 255 }
const MAX_ELS = 5
// Under this share it is a label or two that lost their fill, as on any page. Over it, the theme reached the paper.
const THEME_SHARE = 0.5

const isSheet = (value: unknown): value is Sheet => isRecord(value) && ['r', 'g', 'b', 'a'].every((channel) => typeof value[channel] === 'number')

const isPrinted = (value: unknown): value is Printed => isRecord(value) && typeof value['key'] === 'number' && typeof value['sel'] === 'string' && isSheet(value['color']) && isSheet(value['paper'])

const paleOf = (text: Printed, level: Level): Pale | null => {
  const bg = blend(text.paper, PAPER)
  const fg = blend(text.color, bg)
  const [ratio, need] = [contrastRatio(fg, bg), textNeed(text.size, text.weight, level)]

  return ratio < need ? { text, fg, bg, ratio, need } : null
}

const causeText = (cause: Cause | null) => (cause === null ? null : `${cause.decl} in ${cause.where}`)

export const paperFinding = (printed: Printed[], level: Level): { finding: Finding; key: number } | null => {
  const pale = printed.flatMap((text) => paleOf(text, level) ?? []).toSorted((first, second) => first.ratio / first.need - second.ratio / second.need)
  const [worst] = pale

  if (worst === undefined || pale.length < printed.length * THEME_SHARE) return null


  const finding: Finding = {
    id: '',
    rule: 'print',
    sev: 'issue',
    wcag: rules.print.wcag,
    n: pale.length,
    els: pale.slice(0, MAX_ELS).map((entry) => entry.text.sel),
    ratio: shownRatio(worst.ratio),
    need: worst.need,
    fg: toHex(worst.fg),
    bg: [toHex(worst.bg)],
    cause: null,
    fix: rules.print.fix,
  }

  return { finding, key: worst.text.key }
}

const readPaper = async (page: Page, level: Level) => {
  const raw = await page.evaluate('globalThis.__contrast.printed()')
  const found = Array.isArray(raw) ? paperFinding(raw.filter(isPrinted), level) : null

  if (found === null) return []


  const finder = await causeFinder(page)

  try {
    return [{ ...found.finding, cause: causeText(await finder.find({ key: found.key, kind: 'text', side: null, pixel: false })) }]
  } finally {
    await finder.dispose()
  }
}

// Pages that dress for the printer in script listen to these two events.
const tell = (page: Page, name: 'beforeprint' | 'afterprint') => page.evaluate(`window.dispatchEvent(new Event('${name}')), undefined`)

export const auditPaper = async (page: Page, scheme: Scheme, level: Level): Promise<Finding[]> => {
  await page.setPrint()
  await tell(page, 'beforeprint')
  await page.frame()

  try {
    return await readPaper(page, level)
  } finally {
    await tell(page, 'afterprint')
    await page.setScheme(scheme)
    await page.frame()
  }
}
