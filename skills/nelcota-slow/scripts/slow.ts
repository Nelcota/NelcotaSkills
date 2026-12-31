// nelcota-slow: uses a page on a weak connection, in a real browser, and says what a person would see go wrong.
// Usage: node scripts/slow.ts <url or html file> [options]   (or: bun scripts/slow.ts ...)
// Needs only a Chromium: Playwright's, Chrome or Edge.

import { parseArgs, USAGE } from './cli/args.ts'
import { runUses } from './cli/run.ts'
import type { Use } from './cli/verdict.ts'
import { firstLine } from './kit/result.ts'

const USAGE_ERROR = 2
const RUNTIME_ERROR = 3

const LABELS: Record<Use['state'], string> = { pass: 'PASS   ', fail: 'FAIL   ', look: 'LOOK   ', skipped: 'skipped' }

const lineOf = (use: Use) => `${LABELS[use.state]} ${use.name}${use.detail === '' ? '' : `: ${use.detail}`}`

const main = async (args: string[]): Promise<number> => {
  if (args.length === 0 || args.includes('--help')) {
    console.log(USAGE)

    return args.length === 0 ? USAGE_ERROR : 0
  }

  const plan = parseArgs(args, process.cwd())

  if (!plan.ok) {
    console.error(`nelcota-slow: ${plan.error}\n\n${USAGE}`)

    return USAGE_ERROR
  }

  const uses = await runUses(plan.value)

  if (!uses.ok) {
    console.error(`nelcota-slow: ${uses.error}`)

    return RUNTIME_ERROR
  }

  console.log(uses.value.map(lineOf).join('\n'))

  return uses.value.some((use) => use.state === 'fail') ? 1 : 0
}

process.exitCode = await main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(`nelcota-slow: ${firstLine(error)}`)

  return RUNTIME_ERROR
})
