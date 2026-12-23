import { numberGroups } from './numbers.ts'
import { nameGroups } from './names.ts'
import { decisionGroups, memberGroups } from './members.ts'
import type { Hunk, Repository } from './repository.ts'
import { type Group, type Place, TEST_FILE, untouchedLines } from './search.ts'
import { fieldGroups } from './fields.ts'
import { callerGroups } from './callers.ts'
import { shapeGroups } from './shapes.ts'
import { storeGroups } from './stores.ts'

const MAX_PLACES = 8
const MAX_GROUPS = 12

const keyOf = (place: Place) => `${place.file}:${place.line}`

// Each place once, in the first group that found it, the likeliest first.
const withoutRepeats = (groups: Group[]): Group[] => {
  const seen = new Set<string>()

  return groups.flatMap((group) => {
    const places = group.places.filter((place) => !seen.has(keyOf(place))).toSorted((a, b) => b.score - a.score)

    for (const place of places) seen.add(keyOf(place))

    return places.length === 0 ? [] : { ...group, places }
  })
}

// A test follows the code, not the other way round.
const isSource = (hunk: Hunk) => !hunk.isNew && !TEST_FILE.test(hunk.file)

export const findReach = (read: Repository): Group[] => {
  const repository = { ...read, hunks: read.hunks.filter(isSource) }
  const lines = untouchedLines(read)

  return withoutRepeats([
    ...memberGroups(repository, lines),
    ...nameGroups(repository.hunks, lines),
    ...numberGroups(repository.hunks, lines),
    ...shapeGroups(repository.hunks, lines),
    ...fieldGroups(repository.hunks, lines),
    ...decisionGroups(repository.hunks, lines),
    ...storeGroups(repository, lines),
    ...callerGroups(repository, lines),
  ])
}

const groupText = ({ title, places }: Group) => {
  const shown = places.slice(0, MAX_PLACES).map((place) => `  ${keyOf(place)}  (${place.why})  ${place.text}`)
  const more = places.length > MAX_PLACES ? [`  and ${places.length - MAX_PLACES} more`] : []

  return [`${title}:`, ...shown, ...more].join('\n')
}

export const reportText = (groups: Group[], changes: number) => {
  if (changes === 0) return 'The diff is empty. Make the change first, or compare with another commit: --base <commit>.'

  if (groups.length === 0) return 'Nothing else in the repository looks like what changed.'

  const hidden = groups.length > MAX_GROUPS ? `\n\nand ${groups.length - MAX_GROUPS} more groups: --json lists all` : ''

  return `${groups.slice(0, MAX_GROUPS).map(groupText).join('\n\n')}${hidden}

These are candidates, found by likeness. Open each one: it is the same change, it stays on purpose, or it is unrelated.`
}
