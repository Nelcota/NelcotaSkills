// nelcota-clicks: clicks everything a page offers to click, in a real browser, and names what does not answer.
// Usage: node scripts/clicks.ts <url or html file> [options]   (or: bun scripts/clicks.ts ...)
// Needs only a Chromium: Playwright's, Chrome or Edge.

import { parseArgs, USAGE } from './cli/args.ts'
import { report } from './cli/report.ts'
import { clickEverything } from './cli/run.ts'
import { firstLine } from './kit/result.ts'

const USAGE_ERROR = 2
const RUNTIME_ERROR = 3

const main = async (args: string[]): Promise<number> => {
  if (args.length === 0 || args.includes('--help')) {
    console.log(USAGE)

    return args.length === 0 ? USAGE_ERROR : 0
  }

  const plan = parseArgs(args, process.cwd())

  if (!plan.ok) {
    console.error(`nelcota-clicks: ${plan.error}\n\n${USAGE}`)

    return USAGE_ERROR
  }

  const result = await clickEverything(plan.value)

  if (!result.ok) {
    console.error(`nelcota-clicks: ${result.error}`)

    return RUNTIME_ERROR
  }

  const { lines, hasFailed } = report(result.value)

  console.log(lines.join('\n'))

  return hasFailed ? 1 : 0
}

process.exitCode = await main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(`nelcota-clicks: ${firstLine(error)}`)

  return RUNTIME_ERROR
})
