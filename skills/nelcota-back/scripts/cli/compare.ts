// What two reads of a screen do not share, in words a person can check.

import type { Shown } from './tab.ts'

const MAX_TEXT = 70

const quoted = (text: string | undefined) => (text === undefined ? 'nothing' : `"${text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text}"`)

const firstMiss = (before: string[], after: string[]) => {
  const at = Array.from({ length: Math.max(before.length, after.length) }, (_, index) => index).find((index) => before[index] !== after[index])

  return at === undefined ? null : `${quoted(before[at])} became ${quoted(after[at])}`
}

// The controls and the content apart: a browser restores a field on its own and leaves the list behind it as it was.
export const missOf = (before: Shown, after: Shown): string | null => {
  const controls = firstMiss(before.controls, after.controls)
  const lines = firstMiss(before.lines, after.lines)

  if (controls === null && lines === null) return null


  return [...(controls === null ? [] : [`control ${controls}`]), ...(lines === null ? [] : [`content ${lines}`])].join('; ')
}

// Each changed parameter that holds a value picked from a fixed list, replaced by one that is not in it.
export const unknownUrls = (url: string, picked: string[]) => {
  const names = [...new URL(url).searchParams].filter(([, value]) => value !== '' && picked.includes(value)).map(([name]) => name)

  return [...new Set(names)].map((name) => {
    const wrong = new URL(url)
    const without = new URL(url)

    wrong.searchParams.set(name, 'not-a-value')
    without.searchParams.delete(name)

    return { name, wrong: wrong.href, without: without.href }
  })
}
