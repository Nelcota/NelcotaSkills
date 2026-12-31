import { eq } from 'drizzle-orm'

import type { Session } from '#contract'
import { listAccesses } from '#server/account'
import type { SignedIn } from '#server/auth'
import { readBilling } from '#server/billing'
import { readToday } from '#server/clock'
import { authTables, openDatabase, tables } from '#server/database'
import { listDevices } from '#server/devices'
import { done } from '#server/http'

const { account } = authTables
const { customer, photo } = tables

const readWaysIn = async (userId: string) => {
  const rows = await openDatabase()
    .select({ provider: account.providerId })
    .from(account)
    .where(eq(account.userId, userId))

  return {
    hasPassword: rows.some(({ provider }) => provider === 'credential'),
    hasGoogle: rows.some(({ provider }) => provider === 'google'),
  }
}

const readProfile = async (userId: string) => {
  const [row] = await openDatabase()
    .select({ customer, photoId: photo.id })
    .from(customer)
    .leftJoin(photo, eq(photo.userId, customer.userId))
    .where(eq(customer.userId, userId))

  if (row === undefined) throw new Error('This account has no customer.')

  return row
}

/** Everything the screens show of the person, and nothing else. */
export const readSession = async (person: SignedIn): Promise<Session> => {
  const { user } = person

  const [today, ways, profile, billing, devices, accesses] = await Promise.all([
    readToday(),
    readWaysIn(user.id),
    readProfile(user.id),
    readBilling(user.id),
    listDevices(user.id),
    listAccesses(person),
  ])

  const { name, document, settings, openedSkills, favoriteSkills } = profile.customer

  return {
    today,
    account: {
      ...ways,
      name,
      document,
      email: user.email,
      photo: profile.photoId === null ? null : `/foto/${profile.photoId}`,
      hasTwoSteps: user.twoFactorEnabled === true,
    },
    ...billing,
    devices,
    accesses,
    settings,
    openedSkills,
    favoriteSkills,
  }
}

/** What the person takes with them: the same facts, as a file. */
export const exportSession = async (person: SignedIn) => {
  return done(JSON.stringify(await readSession(person), null, 2))
}
