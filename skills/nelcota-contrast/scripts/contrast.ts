// nelcota-contrast: a contrast audit for web pages, read from the pixels on screen in a real browser.
// Usage: node scripts/contrast.ts audit <url|file> [options]   (or: bun scripts/contrast.ts ...)
// Needs only a Chromium (Playwright's, Chrome, Edge) or a running Chrome with --remote-debugging-port.

import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { firstLine } from './kit/result.ts'
import { parseArgs, USAGE, type Parsed } from './cli/args.ts'
import { askedGaps, diffReports, diffText, hasFailedRun, hasRegression, readReport } from './cli/compare.ts'
import { resolvePlan } from './cli/plan.ts'
import { exitCodeOf, toJson, toText } from './cli/report.ts'
import { runAudit } from './cli/run.ts'

const USAGE_ERROR = 2
const RUNTIME_ERROR = 3

type Outcome = { code: number; error: string | null; text?: string }

const audit = async (parsed: Parsed): Promise<Outcome> => {
  const plan = resolvePlan(parsed.positional, parsed.flags, process.cwd())

  if (!plan.ok) return { code: USAGE_ERROR, error: plan.error }


  const report = await runAudit(plan.value)

  if (!report.ok) return { code: RUNTIME_ERROR, error: report.error }


  writeFileSync(join(plan.value.out, 'report.json'), toJson(report.value))

  return { code: exitCodeOf(report.value, plan.value.failOn), error: null, text: plan.value.format === 'text' ? toText(report.value) : toJson(report.value) }
}

const compare = (parsed: Parsed): Outcome => {
  const [beforeDir, afterDir] = parsed.positional

  if (beforeDir === undefined || afterDir === undefined) return { code: USAGE_ERROR, error: 'compare needs <before-dir> <after-dir>' }


  const before = readReport(beforeDir)
  const after = readReport(afterDir)

  if (!before.ok) return { code: USAGE_ERROR, error: before.error }

  if (!after.ok) return { code: USAGE_ERROR, error: after.error }


  const diffs = diffReports(before.value, after.value)

  const gaps = askedGaps(before.value, after.value)
  const text = diffText(diffs, gaps)

  if (hasFailedRun(diffs) || gaps.length > 0) return { code: RUNTIME_ERROR, error: null, text }


  return { code: hasRegression(diffs) ? 1 : 0, error: null, text }
}

const main = async (args: string[]): Promise<Outcome> => {
  const parsed = parseArgs(args)

  if (!parsed.ok) return { code: USAGE_ERROR, error: `${parsed.error}\n\n${USAGE}` }

  if (parsed.value.command === 'help') return { code: 0, error: null, text: USAGE }

  if (parsed.value.command === 'compare') return compare(parsed.value)


  return audit(parsed.value)
}

const outcome = await main(process.argv.slice(2)).catch((error: unknown): Outcome => ({ code: RUNTIME_ERROR, error: firstLine(error) }))

if (outcome.text !== undefined) console.log(outcome.text)

if (outcome.error !== null) console.error(`nelcota-contrast: ${outcome.error}`)

process.exitCode = outcome.code
