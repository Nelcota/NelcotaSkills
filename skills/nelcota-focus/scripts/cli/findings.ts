// Raw observations become findings, and findings with the same rule and cause become one: a single CSS rule that
// takes the ring off fourteen buttons is one thing to fix, not fourteen.

import { RULE_ORDER, RULES, type Rule, type Severity } from './rules.ts'

export type Observation = { rule: Rule; sel: string; cause: string | null; sev?: Severity }

export type Finding = { id: string; rule: Rule; sev: Severity; wcag: string | null; apg?: true; n: number; els: string[]; cause: string | null; fix: string }

// A finding lists this many elements; n still counts them all.
const MAX_ELEMENTS = 5

// The same rule on sibling copies (three FAQ answers, ten cards) differs only by position: :nth-of-type goes, so
// one CSS rule is one finding, and the cause reads like that rule; els keeps the exact selectors.
const POSITION = /:nth-of-type\(\d+\)/gu

const sharedCause = (cause: string | null) => cause?.replace(POSITION, '') ?? null

const groupKey = (observation: Observation) => `${observation.rule}|${observation.sev ?? ''}|${sharedCause(observation.cause) ?? observation.sel}`

const severityRank = (sev: Severity) => (sev === 'issue' ? 0 : 1)

const compareFindings = (a: Finding, b: Finding) => {
  const bySeverity = severityRank(a.sev) - severityRank(b.sev)

  if (bySeverity !== 0) return bySeverity


  const byRule = RULE_ORDER.indexOf(a.rule) - RULE_ORDER.indexOf(b.rule)

  return byRule === 0 ? b.n - a.n : byRule
}

const toFinding = (group: Observation[]): Finding | null => {
  const first = group[0]

  if (first === undefined) return null


  const info = RULES[first.rule]
  // Two copies of the same markup can share a selector: n counts what was seen, els lists the distinct selectors.
  const els = [...new Set(group.map((observation) => observation.sel))]

  return { id: '', rule: first.rule, sev: first.sev ?? info.sev, wcag: info.wcag, ...(info.wcag === null ? { apg: true } : {}), n: group.length, els: els.slice(0, MAX_ELEMENTS), cause: sharedCause(first.cause), fix: info.fix }
}

export const groupFindings = (observations: Observation[]): Finding[] => {
  const groups = new Map<string, Observation[]>()

  for (const observation of observations) {
    const key = groupKey(observation)

    groups.set(key, [...(groups.get(key) ?? []), observation])
  }

  return [...groups.values()]
    .flatMap((group) => toFinding(group) ?? [])
    .toSorted(compareFindings)
    .map((finding, index) => ({ ...finding, id: `F${String(index + 1)}` }))
}

export type Summary = { issue: number; warn: number }

export const summarize = (findings: Finding[]): Summary => ({
  issue: findings.filter((finding) => finding.sev === 'issue').length,
  warn: findings.filter((finding) => finding.sev === 'warn').length,
})
