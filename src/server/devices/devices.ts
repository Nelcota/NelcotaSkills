import { and, desc, eq, sql } from 'drizzle-orm'

import type { Device } from '#contract'
import { hashToken, type SignedIn } from '#server/auth'
import { openDatabase, tables } from '#server/database'
import { done, failed } from '#server/http'
import { takeTurn } from '#server/limits'
import { sendMail, writeCommandMail } from '#server/mail'

import { isOpen } from './requests.ts'

const { device, deviceRequest } = tables

const COMMANDS = { max: 5, minutes: 60 } as const

type DeviceRow = typeof device.$inferSelect

const toDevice = (
  { id, name, system, kind, isConnected, assistants }: DeviceRow,
  isInUse: boolean,
): Device => ({ id, name, system, kind, isConnected, isInUse, assistants })

/** The computers of the person. The one seen last is the one in use. */
export const listDevices = async (userId: string): Promise<Device[]> => {
  const rows = await openDatabase()
    .select()
    .from(device)
    .where(eq(device.userId, userId))
    .orderBy(desc(device.seenAt))

  const inUse = rows.find(({ isConnected }) => isConnected)

  return rows.map((row) => toDevice(row, row.id === inUse?.id))
}

/** Lets in the computer that was on the screen, and no other that asked meanwhile. */
export const allow = async ({ user }: SignedIn, requestId: string) => {
  const isAsked = and(eq(deviceRequest.id, requestId), eq(deviceRequest.userId, user.id))

  const row = await openDatabase().transaction(async (store) => {
    // Of two clicks at the same moment, only one finds it still waiting.
    const [taken] = await store
      .update(deviceRequest)
      .set({ status: 'allowed' })
      .where(and(isAsked, isOpen()))
      .returning()

    if (taken === undefined) return null

    const { name, system, kind, assistants } = taken

    const [added] = await store
      .insert(device)
      .values({ id: crypto.randomUUID(), userId: user.id, name, system, kind, assistants })
      .returning()

    if (added === undefined) throw new Error('The computer was not written.')

    await store.update(deviceRequest).set({ deviceId: added.id }).where(isAsked)

    return added
  })

  return row === null ? failed('unavailable') : done(toDevice(row, true))
}

const setConnected = async ({ user }: SignedIn, id: string, isConnected: boolean) => {
  await openDatabase()
    .update(device)
    .set({ isConnected })
    .where(and(eq(device.id, id), eq(device.userId, user.id)))

  return done(null)
}

export const disconnect = (person: SignedIn, id: string) => setConnected(person, id, false)

export const reconnect = (person: SignedIn, id: string) => setConnected(person, id, true)

export const sendCommandByEmail = async ({ user }: SignedIn) => {
  if (!(await takeTurn(`command-mail:${user.id}`, COMMANDS))) return failed('unavailable')

  await sendMail({ kind: 'connect-command', to: user.email, mail: writeCommandMail() })

  return done(null)
}

/** The computer that shows this token, seen now. Null for one that was disconnected. */
export const findByToken = async (token: string) => {
  const [row] = await openDatabase()
    .update(device)
    .set({ seenAt: sql`now()` })
    .where(and(eq(device.tokenHash, hashToken(token)), eq(device.isConnected, true)))
    .returning()

  return row ?? null
}
