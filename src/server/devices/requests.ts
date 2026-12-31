import { randomInt } from 'node:crypto'

import { and, desc, eq, gt, isNull, or, sql } from 'drizzle-orm'

import type { DeviceRequest } from '#contract'
import { hashToken, newToken, type SignedIn } from '#server/auth'
import { openDatabase, tables } from '#server/database'
import { done, failed } from '#server/http'

const { device, deviceRequest } = tables

const REQUEST_MINUTES = 15
const HALF = 4

/** No letter or number that looks like another: the person may have to type it. */
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'

const newHalf = () => {
  return Array.from({ length: HALF }, () => LETTERS.charAt(randomInt(LETTERS.length))).join('')
}

export type NewRequest = Omit<DeviceRequest, 'id'> &
  Pick<typeof device.$inferInsert, 'assistants'>

/** A computer that ran the command. It keeps the secret, and shows the code to the person. */
export const startRequest = async (computer: NewRequest) => {
  const secret = newToken()
  const code = `${newHalf()}-${newHalf()}`

  await openDatabase()
    .insert(deviceRequest)
    .values({
      ...computer,
      id: crypto.randomUUID(),
      secretHash: hashToken(secret),
      code,
      expiresAt: sql`now() + make_interval(mins => ${REQUEST_MINUTES})`,
    })

  return { secret, code }
}

export const isOpen = () => {
  return and(eq(deviceRequest.status, 'waiting'), gt(deviceRequest.expiresAt, sql`now()`))
}

/** The page the computer opened says whose it is. Nobody else can claim it after that. */
export const claimRequest = async ({ user }: SignedIn, typed: string) => {
  const code = typed.trim().toUpperCase()
  const [claimed] = await openDatabase()
    .update(deviceRequest)
    .set({ userId: user.id })
    .where(
      and(
        eq(deviceRequest.code, code),
        isOpen(),
        or(isNull(deviceRequest.userId), eq(deviceRequest.userId, user.id)),
      ),
    )
    .returning({ id: deviceRequest.id })

  return claimed === undefined ? failed('expired-code') : done(null)
}

const findWaiting = async (userId: string) => {
  const [row] = await openDatabase()
    .select()
    .from(deviceRequest)
    .where(and(eq(deviceRequest.userId, userId), isOpen()))
    .orderBy(desc(deviceRequest.expiresAt))
    .limit(1)

  return row ?? null
}

export const findRequest = async ({ user }: SignedIn) => {
  const waiting = await findWaiting(user.id)

  if (waiting === null) return done(null)

  const { id, name, system, kind } = waiting

  return done<DeviceRequest>({ id, name, system, kind })
}

export const deny = async ({ user }: SignedIn) => {
  await openDatabase()
    .update(deviceRequest)
    .set({ status: 'denied' })
    .where(and(eq(deviceRequest.userId, user.id), isOpen()))

  return done(null)
}

/** What the computer asks while it waits. The token is given once, and only its hash is kept. */
export const collectToken = async (secret: string) => {
  return openDatabase().transaction(async (store) => {
    const [row] = await store
      .select()
      .from(deviceRequest)
      .where(
        and(
          eq(deviceRequest.secretHash, hashToken(secret)),
          gt(deviceRequest.expiresAt, sql`now()`),
        ),
      )
      .for('update')

    if (row === undefined || row.status === 'done') return { status: 'expired' } as const

    if (row.status !== 'allowed' || row.deviceId === null) return { status: row.status }

    const token = newToken()

    await store
      .update(device)
      .set({ tokenHash: hashToken(token) })
      .where(eq(device.id, row.deviceId))
    await store
      .update(deviceRequest)
      .set({ status: 'done' })
      .where(eq(deviceRequest.id, row.id))

    return { status: 'allowed', token } as const
  })
}
