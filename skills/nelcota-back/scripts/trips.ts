// nelcota-back: takes the trips people take (Back, reload, a shared link, Back on a phone) in a real browser.
// Usage: node scripts/trips.ts <url or html file> [options]   (or: bun scripts/trips.ts ...)
// Needs only a Chromium: Playwright's, Chrome or Edge.

import { parseArgs, USAGE } from './cli/args.ts'
import { runTrips, type Trip } from './cli/run.ts'
import { firstLine } from './kit/result.ts'

const USAGE_ERROR = 2
const RUNTIME_ERROR = 3

const LABELS: Record<Trip['state'], string> = { pass: 'PASS   ', fail: 'FAIL   ', skipped: 'skipped' }

const lineOf = (trip: Trip) => `${LABELS[trip.state]} ${trip.name}${trip.detail === '' ? '' : `: ${trip.detail}`}`

const main = async (args: string[]): Promise<number> => {
  if (args.length === 0 || args.includes('--help')) {
    console.log(USAGE)

    return args.length === 0 ? USAGE_ERROR : 0
  }

  const plan = parseArgs(args, process.cwd())

  if (!plan.ok) {
    console.error(`nelcota-back: ${plan.error}\n\n${USAGE}`)

    return USAGE_ERROR
  }

  const trips = await runTrips(plan.value)

  if (!trips.ok) {
    console.error(`nelcota-back: ${trips.error}`)

    return RUNTIME_ERROR
  }

  console.log(trips.value.map(lineOf).join('\n'))

  return trips.value.some((trip) => trip.state === 'fail') ? 1 : 0
}

process.exitCode = await main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(`nelcota-back: ${firstLine(error)}`)

  return RUNTIME_ERROR
})
