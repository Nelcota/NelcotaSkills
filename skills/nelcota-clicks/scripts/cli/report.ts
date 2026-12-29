// The result in a few lines: what does not answer first, then what is left to judge, then the count of what works.

import type { Run } from './run.ts'
import { ONCE, type Outcome, type State } from './trial.ts'

const LABELS: Record<Exclude<State, 'pass'>, string> = { fail: 'FAIL', look: 'LOOK', left: 'left' }
const NAMES_SHOWN = 3

// Names come from the page: one line, in quotes, so they never pass for words of the report.
const INVISIBLE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu

const quoted = (text: string) => JSON.stringify(text.replace(INVISIBLE, ' ').trim())

const namesOf = (outcomes: Outcome[]) => {
  const names = [...new Set(outcomes.map(({ thing }) => (thing.name === '' ? 'no name' : quoted(thing.name))))]
  const more = names.length - NAMES_SHOWN

  return `${names.slice(0, NAMES_SHOWN).join(', ')}${more > 0 ? ` and ${String(more)} more` : ''}`
}

// Things drawn by the same code with the same problem are one line: one fix solves them.
const grouped = (outcomes: Outcome[]) => {
  const groups = new Map<string, Outcome[]>()

  for (const outcome of outcomes) {
    const { thing, detail } = outcome
    const key = detail === ONCE ? detail : `${thing.group}|${detail}`

    groups.set(key, [...(groups.get(key) ?? []), outcome])
  }

  return [...groups.values()]
}

const lineOf = (label: string, alike: Outcome[], all: Outcome[]) => {
  const [first] = alike

  if (first === undefined) return ''

  const { group, where } = first.thing
  const working = all.filter(({ thing, state }) => state === 'pass' && thing.group === group).length
  const equals = working === 0 || label === LABELS.left ? '' : `. ${String(working)} drawn the same way answer${working === 1 ? 's' : ''}`

  return `${label}  ${namesOf(alike)} (${where}) ${first.detail.replace(INVISIBLE, ' ')}${equals}`
}

const linesOf = (outcomes: Outcome[], state: Exclude<State, 'pass'>) =>
  grouped(outcomes.filter((outcome) => outcome.state === state)).map((alike) => lineOf(LABELS[state], alike, outcomes))

export const report = ({ outcomes, outside, over, notes }: Run) => {
  const count = (wanted: State) => outcomes.filter(({ state }) => state === wanted).length

  const hasFailed = count('fail') > 0
  const rest = [
    `${hasFailed ? 'FAIL' : 'PASS'}  ${String(outcomes.length)} things tried: ${String(count('pass'))} answer, ${String(count('fail'))} do not, ${String(count('look'))} to judge, ${String(count('left'))} left`,
    ...(outside > 0 ? [`left  ${String(outside)} that lead to another site or program were not clicked`] : []),
    ...(over > 0 ? [`left  ${String(over)} were over the limit: run again with --limit ${String(outcomes.length + over)}, or with --scope`] : []),
    ...notes.map((note) => `left  ${note}`),
  ]

  if (outcomes.length === 0) return { lines: ['LOOK  nothing on the page looks like something to click', ...rest.slice(1)], hasFailed: false }

  return { lines: [...linesOf(outcomes, 'fail'), ...linesOf(outcomes, 'look'), ...linesOf(outcomes, 'left'), ...rest], hasFailed }
}
