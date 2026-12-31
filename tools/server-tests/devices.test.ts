import { afterAll, beforeAll, expect, test } from 'bun:test'

import { openSession } from '#server/auth'
import {
  allow,
  claimRequest,
  collectToken,
  deny,
  disconnect,
  findByToken,
  findRequest,
  listDevices,
  startRequest,
} from '#server/devices'
import { sendMessage } from '#server/help'
import { setFavorite } from '#server/library'
import { readSession } from '#server/session'

import { hasDatabase, openTestSite, readLastMail, TestBrowser, type TestSql } from './test-site'

/** Left out only on a computer without the database: CI always has one. */
const onSite = test.skipIf(!hasDatabase)

const LAPTOP = {
  name: 'Notebook da Ana',
  system: 'Windows',
  kind: 'laptop' as const,
  assistants: ['claude' as const],
}

let sql: TestSql

beforeAll(async () => {
  if (!hasDatabase) return

  sql = await openTestSite('devices')
})

afterAll(async () => {
  if (hasDatabase) await sql.end()
})

/** The id of the computer on the screen of somebody. */
const readShown = async (person: Awaited<ReturnType<typeof newPerson>>) => {
  return (await findRequest(person)).value?.id ?? ''
}

const newPerson = async (id: string) => {
  await sql`insert into "user" (id, name, email, email_verified) values (${id}, '', ${`${id}@exemplo.com`}, true)`
  await sql`insert into customer (user_id) values (${id})`

  const browser = new TestBrowser()

  await browser.visit((visit) => openSession(visit, id))

  return browser.person()
}

onSite('a computer is only connected by who says yes, once, and gets one token', async () => {
  const ana = await newPerson('ana')
  const bia = await newPerson('bia')
  const { secret, code } = await startRequest(LAPTOP)

  expect(await findRequest(ana)).toEqual({ ok: true, value: null })
  expect(await claimRequest(ana, code.toLowerCase())).toEqual({ ok: true, value: null })
  expect(await claimRequest(bia, code)).toEqual({ ok: false, error: 'expired-code' })
  expect(await collectToken(secret)).toEqual({ status: 'waiting' })

  const request = await readShown(ana)

  // Only who the computer is waiting for can let it in.
  expect(await allow(bia, request)).toEqual({ ok: false, error: 'unavailable' })

  const answers = await Promise.all([allow(ana, request), allow(ana, request)])

  expect(answers.filter(({ ok }) => ok)).toHaveLength(1)
  expect(await listDevices('ana')).toHaveLength(1)

  const collected = await collectToken(secret)

  expect(collected.status).toBe('allowed')
  expect(await collectToken(secret)).toEqual({ status: 'expired' })

  const token = 'token' in collected ? collected.token : ''
  const device = await findByToken(token)

  expect(device?.userId).toBe('ana')

  // Somebody else's computer cannot be disconnected.
  await disconnect(bia, device?.id ?? '')
  expect(await findByToken(token)).not.toBeNull()
  await disconnect(ana, device?.id ?? '')
  expect(await findByToken(token)).toBeNull()
})

onSite('a computer that was refused hears of it', async () => {
  const caio = await newPerson('caio')
  const { secret, code } = await startRequest(LAPTOP)

  await claimRequest(caio, code)

  const request = await readShown(caio)

  await deny(caio)

  expect(await collectToken(secret)).toEqual({ status: 'denied' })
  expect(await allow(caio, request)).toEqual({
    ok: false,
    error: 'unavailable',
  })
})

onSite('a message is written down before it has a number, and is never a tag', async () => {
  const sent = await sendMessage({
    topic: 'billing',
    message: 'Quero <img src=x onerror=alert(1)>',
    email: 'ana@exemplo.com',
    owner: null,
  })

  if (!sent.ok) throw new Error(sent.error)

  const [row] = await sql`select message from help_ticket where id = ${sent.value.id}`

  expect(row?.['message']).toContain('<img')
  expect((await readLastMail(sql, 'help-received')).html).not.toContain('<img src=x')
})

onSite('what the person keeps comes back in the order it was kept', async () => {
  const duda = await newPerson('duda')

  await setFavorite(duda, { skill: 'nelcota-forms', isFavorite: true })
  await setFavorite(duda, { skill: 'nelcota-back', isFavorite: true })
  await setFavorite(duda, { skill: 'nelcota-forms', isFavorite: true })

  expect((await readSession(duda)).favoriteSkills).toEqual(['nelcota-back', 'nelcota-forms'])
})
