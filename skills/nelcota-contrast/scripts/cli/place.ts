// Where a color is fixed. A token that fails on one background and passes on all the others is not the place:
// changing it would mend a label and ruin the page. The place is then whatever sets that background.

import { blend, contrastRatio, shownRatio, toHex, type Rgb } from '../color/color.ts'
import { nearestPassing } from '../color/suggest.ts'
import type { Back } from '../probe/types.ts'
import type { Cause, CauseFinder } from './cause.ts'
import type { Measured } from './scan.ts'

export type Placed = { measured: Measured; fg: Rgb; bg: Rgb; cause: Cause | null }

// The elements that read the same color, by its cause, and would fail or fade with the change.
export type Spared = { count: number; more: boolean }

// A change that keeps this much of the contrast a passing element has does it no harm.
const KEPT = 0.75
// Passing elements asked where their color comes from, for each color.
const MAX_ASKED = 12
const MAX_PLACES = 3

const samePaint = (first: Measured, second: Measured) =>
  first.paint !== null && second.paint !== null && (['r', 'g', 'b', 'a'] as const).every((channel) => first.paint?.[channel] === second.paint?.[channel])

const passes = (measured: Measured) => measured.text !== null && measured.text.worst >= measured.need

const isHarmed = (measured: Measured, color: Rgb) => {
  if (measured.text === null || measured.paint === null) return false


  const { background } = measured.text
  const before = contrastRatio(blend(measured.paint, background), background)
  const after = contrastRatio(color, background)

  return after < measured.need || after < before * KEPT
}

const isSameCause = (first: Cause, second: Cause) => {
  if (first.token !== null || second.token !== null) return first.token === second.token


  return first.decl === second.decl && first.where === second.where
}

// Faded text is fixed at its opacity and text over an image with a scrim: neither is about the token.
const hasOnePlace = (failing: Measured) => failing.edge === null && failing.fade === null && failing.text?.varied === false

export const placeFinder = (measured: Measured[], finder: CauseFinder['find']) => {
  const causes = new Map<number, Promise<Cause | null>>()

  const causeOf = (entry: Measured) => {
    const known = causes.get(entry.key) ?? finder({ key: entry.key, kind: entry.kind, side: null, pixel: false })

    causes.set(entry.key, known)

    return known
  }

  // Those the change would hurt.
  const harmedBy = ({ measured: failing, fg, bg }: Placed) => {
    const color = nearestPassing(fg, [bg], failing.need)

    if (color === null) return []


    return measured.filter((entry) => entry.key !== failing.key && samePaint(entry, failing) && passes(entry) && isHarmed(entry, color))
  }

  // null: the color can change where it is defined, and nothing that passes today is worse for it.
  return async (placed: Placed): Promise<Spared | null> => {
    const { cause } = placed

    if (cause === null || !hasOnePlace(placed.measured)) return null


    const harmed = harmedBy(placed)
    const asked = harmed.slice(0, MAX_ASKED)

    let count = 0

    for (const entry of asked) {
      const other = await causeOf(entry)

      if (other !== null && isSameCause(cause, other)) count += 1
    }

    return count === 0 ? null : { count, more: harmed.length > asked.length }
  }
}

const placeOf = (back: Back) => (back.inline ? `${back.sel} (its style attribute)` : back.sel)

const placesOf = (group: Placed[]) => {
  const places = [...new Set(group.flatMap(({ measured }) => (measured.back === null || measured.back === undefined ? [] : [placeOf(measured.back)])))]
  const more = places.length - MAX_PLACES

  if (places.length === 0) return 'on these elements'


  return `where their background is set: ${places.slice(0, MAX_PLACES).join(', ')}${more > 0 ? ` and ${String(more)} more` : ''}`
}

export const localFix = (group: Placed[], first: Placed, spared: Spared) => {
  const backgrounds = group.map((entry) => entry.bg)
  const color = nearestPassing(first.fg, backgrounds, first.measured.need)
  const name = first.cause?.token ?? 'the shared color'
  const keep = `Leave ${name} alone: ${toHex(first.fg)} passes on ${String(spared.count)}${spared.more ? '+' : ''} other element${spared.count === 1 ? '' : 's'} that would get worse`

  if (color === null) return `Set the text color ${placesOf(group)}. No single color passes on all of them: pick dark or light text from each background, with contrast-color() or its luminance in code. ${keep}`


  const worst = Math.min(...backgrounds.map((background) => contrastRatio(color, background)))

  return `Set the text color ${placesOf(group)}. ${toHex(color)} or stronger passes (${String(shownRatio(worst))}:1), or give them a background of this theme. ${keep}`
}
