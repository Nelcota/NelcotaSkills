import postgres from 'postgres'

import type { SignedIn, Visit } from '#server/auth'

import { migrate } from '../server/migrate'

// The database of `bun run dev`, or the one CI starts. Each test file gets one of its own in it.
const SERVER =
  process.env['TEST_DATABASE_URL'] ?? 'postgres://nelcota:nelcota@127.0.0.1:5463/nelcota_skills'

/** In CI a missing database is an error; on a computer without Docker these tests are left out. */
const isRequired = process.env['CI'] !== undefined

const connects = async () => {
  const sql = postgres(SERVER, { max: 1, connect_timeout: 2 })

  try {
    await sql`select 1`

    return true
  } catch (error) {
    if (isRequired) throw error

    return false
  } finally {
    await sql.end()
  }
}

export const hasDatabase = await connects()

/** A new and empty site: its own database, on a local computer, with the example coupons. */
export const openTestSite = async (name: string) => {
  const database = `test_${name}`
  const url = new URL(SERVER)
  const admin = postgres(SERVER, { max: 1, onnotice: () => undefined })

  await admin.unsafe(`drop database if exists ${database} with (force)`)
  await admin.unsafe(`create database ${database}`)
  await admin.end()

  url.pathname = `/${database}`
  process.env['DATABASE_URL'] = url.href
  process.env['AUTH_SECRET'] = 'only-for-tests-only-for-tests-only-for-tests'
  process.env['SITE_URL'] = 'http://localhost:3000'
  process.env['IS_LOCAL'] = 'true'
  // Two files may run in one process, and the connection is kept outside the modules.
  globalThis.nelcotaDatabase = undefined
  await migrate(url.href)

  const sql = postgres(url.href, { max: 2, onnotice: () => undefined })

  await sql`
    insert into coupon (code, percent, is_yearly_only, expires_on) values
      ('NELCOTA10', 10, false, null), ('ANUAL10', 10, true, null), ('VENCIDO', 10, false, '2026-01-31')`

  return sql
}

export type TestSql = Awaited<ReturnType<typeof openTestSite>>

/** One browser: it keeps its cookies from one call to the next. */
export class TestBrowser {
  readonly #cookies = new Map<string, string>()

  async visit<Value>(work: (visit: Visit) => Promise<Value>) {
    const headers = new Headers({
      cookie: [...this.#cookies].map((pair) => pair.join('=')).join('; '),
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 Safari/537.36',
    })
    const visit: Visit = { headers, cookies: [] }
    const value = await work(visit)

    for (const cookie of visit.cookies) this.#keep(cookie)

    return value
  }

  async findPerson() {
    const { findSignedIn } = await import('#server/auth')

    return this.visit(findSignedIn)
  }

  async person(): Promise<SignedIn> {
    const person = await this.findPerson()

    if (person === null) throw new Error('Nobody is signed in in this browser.')

    return person
  }

  #keep(cookie: string) {
    const [pair = ''] = cookie.split(';')
    const at = pair.indexOf('=')

    this.#cookies.set(pair.slice(0, at), pair.slice(at + 1))
  }
}

/** What the last message of a kind says: its words, and the token of its button. */
export const readLastMail = async (sql: TestSql, kind: string) => {
  const [mail] = await sql<{ subject: string; html: string; sent_to: string }[]>`
    select subject, html, sent_to from local_mail where kind = ${kind}
    order by created_at desc limit 1`

  if (mail === undefined) throw new Error(`No message of the kind ${kind}.`)

  const token = /codigo=([^"&]+)/.exec(mail.html)?.[1] ?? ''

  return { ...mail, to: mail.sent_to, token, code: mail.subject.replaceAll(/\D/g, '') }
}

export const countMails = async (sql: TestSql, kind: string) => {
  const [row] = await sql<{ count: number }[]>`
    select count(*)::int as count from local_mail where kind = ${kind}`

  return row?.count ?? 0
}
