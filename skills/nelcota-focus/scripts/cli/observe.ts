// What the Tab walk saw, as observations: each stop on its own, the pairs Tab took backwards, and how the walk ended.

import { isReadBefore } from '../probe/geometry.ts'
import type { OrderCause, Snap } from '../probe/types.ts'
import type { Observation } from './findings.ts'
import type { Stop, Walk } from './walk.ts'

export type Pair = { from: Stop; to: Stop }

export type OrderJump = Pair & { cause: OrderCause }

// Roles that have no name by design.
const NAMELESS_ROLES = new Set(['none', 'presentation'])

// A stop the user cannot see has no place in the reading order: it is reported as hidden, not as out of order.
const isSeen = (stop: Stop) => stop.vis !== 'hidden' && stop.vis !== 'offscreen'

// Consecutive stops where Tab went to something drawn before the previous one.
// Hidden stops in between are skipped: they are reported on their own, and the jump is between what the user sees.
export const backwardPairs = (stops: Stop[]): Pair[] => {
  const seen = stops.filter(isSeen)

  return seen.slice(1).flatMap((to, index) => {
    const from = seen[index]

    return from !== undefined && isReadBefore(from.box, to.box) ? [{ from, to }] : []
  })
}

const missingRing = (stop: Stop, ringCause: string | null): Observation[] => {
  if (stop.ring !== 'none') return []

  if (stop.ringClip !== null) return [{ rule: 'clipped-ring', sel: stop.sel, cause: stop.ringClip, sev: 'issue' }]


  return [{ rule: 'no-ring', sel: stop.sel, cause: ringCause }]
}

const visibilityObservations = (stop: Stop, ringCause: string | null): Observation[] => {
  if (stop.vis === 'offscreen') return [{ rule: 'hidden-focus', sel: stop.sel, cause: stop.cover }]

  if (stop.vis === 'hidden') return stop.ring === 'none' ? [{ rule: 'hidden-focus', sel: stop.sel, cause: stop.cover }] : []

  // Under a bar the captured area shows the bar either way: the ring cannot be judged, the cover can.
  if (stop.vis === 'covered') return [{ rule: 'obscured', sel: stop.sel, cause: stop.cover }]


  const ring = missingRing(stop, ringCause)

  return stop.vis === 'partly' ? [...ring, { rule: 'obscured', sel: stop.sel, cause: stop.cover, sev: 'warn' }] : ring
}

const nameObservations = (stop: Stop): Observation[] => {
  if (stop.name !== '' || NAMELESS_ROLES.has(stop.role)) return []


  return [{ rule: 'no-name', sel: stop.sel, cause: null }]
}

// What the forward walk alone cannot show: the page scrolled sideways, an outline cut by its container.
const layoutObservations = (stop: Stop): Observation[] => {
  const found: Observation[] = []

  if (stop.side !== null) found.push({ rule: 'sideways', sel: stop.sel, cause: stop.side })

  if (stop.ring === 'shown' && stop.ringClip !== null) found.push({ rule: 'clipped-ring', sel: stop.sel, cause: stop.ringClip })


  return found
}

export const stopObservations = (stop: Stop, ringCause: string | null): Observation[] => [...visibilityObservations(stop, ringCause), ...layoutObservations(stop), ...nameObservations(stop)]

// A stop the forward walk saw clear that a bar covers on the way back with Shift+Tab.
const backObservations = (walk: Walk, back: Map<number, Snap>): Observation[] =>
  walk.stops.flatMap((stop): Observation[] => {
    const seen = back.get(stop.key)

    if (seen === undefined || stop.vis === 'covered' || stop.vis === 'partly') return []


    const cause = `${seen.cover ?? 'a pinned bar'}, going back with Shift+Tab`

    return [seen.vis === 'covered' ? { rule: 'obscured', sel: stop.sel, cause } : { rule: 'obscured', sel: stop.sel, cause, sev: 'warn' }]
  })

const endingObservations = (walk: Walk): Observation[] => {
  const start = walk.stops[walk.loopFrom]

  if (start === undefined) return []

  if (walk.ending === 'stuck') return [{ rule: 'stuck', sel: start.sel, cause: 'Tab leaves focus on it' }]

  if (walk.ending !== 'trap') return []


  const loop = walk.stops.slice(walk.loopFrom)
  const cause = `Tab cycles among ${String(loop.length)} stops from ${start.sel} and never reaches the rest of the page`

  return loop.map((stop) => ({ rule: 'trap', sel: stop.sel, cause }))
}

const orderObservation = (jump: OrderJump): Observation => ({ rule: 'order', sel: `${jump.from.sel} → ${jump.to.sel}`, cause: `${jump.cause.sel} { ${jump.cause.decl} }` })

export const walkObservations = (walk: Walk, ringCauses: Map<number, string | null>, jumps: OrderJump[], back: Map<number, Snap>): Observation[] => [
  ...backObservations(walk, back),
  ...walk.stops.flatMap((stop) => stopObservations(stop, ringCauses.get(stop.key) ?? null)),
  ...jumps.map(orderObservation),
  ...endingObservations(walk),
]
