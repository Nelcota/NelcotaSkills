import { parseArgs } from 'node:util'

import { findReach, reportText } from './reach/report.ts'
import { readRepository } from './reach/repository.ts'

const HELP = `Reads the diff and lists where the same value, name, mistake or option still is.

  node reach.ts [folder] [--base <commit>] [--json]

  folder   a folder of the repository (default: the current one)
  --base   what to compare the files with (default: HEAD, the changes not committed yet)
  --json   every place found, as JSON

It changes nothing. Exit code: 0 when it ran, 2 when it could not.`

const readOptions = () => {
  try {
    return parseArgs({
      allowPositionals: true,
      options: { base: { type: 'string', default: 'HEAD' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
    })
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

const refuse = (message: string) => {
  console.error(message)
  process.exitCode = 2
}

const main = () => {
  const options = readOptions()

  if (typeof options === 'string') return refuse(`${options}\n\n${HELP}`)

  if (options.values.help === true) return console.info(HELP)

  const repository = readRepository(options.positionals[0] ?? '.', options.values.base)

  if (!repository.ok) return refuse(repository.error)

  const groups = findReach(repository.value)

  if (options.values.json === true) return console.info(JSON.stringify(groups, null, 2))

  console.info(reportText(groups, repository.value.hunks.length))
}

main()
