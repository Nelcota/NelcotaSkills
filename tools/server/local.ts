import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { appendFile, readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'

import postgres from 'postgres'

import { migrate } from './migrate'

// `bun run dev`: starts the database, updates its tables and opens the site, all on this computer.

const ENV_FILE = '.env.local'
const DATABASE_URL = 'postgres://nelcota:nelcota@127.0.0.1:5463/nelcota_skills'
const DEFAULT_PORT = '3000'

/** Each computer has its own secret, made the first time and never committed. */
const readSecret = async () => {
  const text = existsSync(ENV_FILE) ? await readFile(ENV_FILE, 'utf8') : ''
  const saved = /^AUTH_SECRET=(.+)$/m.exec(text)?.[1]

  if (saved !== undefined) return saved

  const secret = randomBytes(32).toString('base64url')

  await appendFile(ENV_FILE, `AUTH_SECRET=${secret}\n`)

  return secret
}

const run = async (command: string[], env: Record<string, string> = {}) => {
  const child = Bun.spawn(command, {
    env: { ...process.env, ...env },
    stdio: ['inherit', 'inherit', 'inherit'],
  })

  const code = await child.exited

  if (code !== 0) process.exit(code)
}

/** The coupons the screens are tried with. They exist only here. */
const addExamples = async () => {
  const sql = postgres(DATABASE_URL, { max: 1 })

  await sql`
    insert into coupon (code, percent, is_yearly_only, expires_on) values
      ('NELCOTA10', 10, false, null), ('ANUAL10', 10, true, null), ('VENCIDO', 10, false, '2026-01-31')
    on conflict do nothing`
  await sql.end()
}

const { values } = parseArgs({
  options: {
    port: { type: 'string', default: DEFAULT_PORT },
    /** Opens the built site, as production would, instead of the development server. */
    built: { type: 'boolean', default: false },
  },
})

await run(['docker', 'compose', '-f', 'infra/compose.yaml', 'up', '--detach', '--wait'])

const ran = await migrate(DATABASE_URL)

console.info(ran.length === 0 ? 'Database up to date' : `Database: ran ${ran.join(', ')}`)
await addExamples()

const site = values.built
  ? ['bun', 'tools/testing/serve-static.ts']
  : ['bun', '--bun', 'vite', 'dev', '--port', values.port, '--strictPort']

await run(site, {
  DATABASE_URL,
  AUTH_SECRET: await readSecret(),
  SITE_URL: `http://localhost:${values.port}`,
  IS_LOCAL: 'true',
  PORT: values.port,
  // The built site reads its skills once, as in production.
  ...(values.built ? { NODE_ENV: 'production' } : {}),
})
