import { readdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

import postgres from 'postgres'

const MIGRATIONS = resolve(
  import.meta.dir,
  '..',
  '..',
  'src',
  'server',
  'database',
  'migrations',
)

/** Any number, the same for everyone that migrates this database: the second one waits. */
const LOCK = 7_216_430

/**
 * Runs, in order and each in full or not at all, the .sql files this database has not seen yet.
 * A file that ran never changes: what comes next is a new one.
 */
export const migrate = async (url: string) => {
  const sql = postgres(url, { max: 1, onnotice: () => undefined })

  try {
    await sql`select pg_advisory_lock(${LOCK})`
    await sql`create table if not exists migration (name text primary key, ran_at timestamptz not null default now())`

    const rows = await sql<{ name: string }[]>`select name from migration`
    const seen = new Set(rows.map(({ name }) => name))
    const files = (await readdir(MIGRATIONS)).filter((name) => name.endsWith('.sql')).toSorted()
    const waiting = files.filter((name) => !seen.has(name))

    for (const name of waiting) {
      const text = await readFile(join(MIGRATIONS, name), 'utf8')

      await sql.begin(async (transaction) => {
        await transaction.unsafe(text)
        await transaction`insert into migration (name) values (${name})`
      })
    }

    return waiting
  } finally {
    await sql.end()
  }
}
