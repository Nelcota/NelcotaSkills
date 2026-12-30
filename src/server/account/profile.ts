import { and, eq, sql } from 'drizzle-orm'
import sharp from 'sharp'

import type { Settings } from '#contract'
import { findPassword, provePassword, type SignedIn } from '#server/auth'
import { authTables, openDatabase, tables } from '#server/database'
import { done, failed } from '#server/http'
import { sendMail, writeDeletedMail } from '#server/mail'

const { customer, photo, subscription } = tables

const PHOTO_SIDE = 320
const PHOTO_START = 'data:image/webp;base64,'

export const saveName = async ({ user }: SignedIn, name: string) => {
  await openDatabase().update(customer).set({ name }).where(eq(customer.userId, user.id))

  return done(null)
}

/** Drawn again from its pixels, so nothing but a picture is ever kept or served. */
const redraw = async (dataUrl: string) => {
  const bytes = Buffer.from(dataUrl.slice(PHOTO_START.length), 'base64')

  return sharp(bytes, { limitInputPixels: 4_000_000 })
    .resize(PHOTO_SIDE, PHOTO_SIDE)
    .webp({ quality: 86 })
    .toBuffer()
}

/** A new photo takes the place of the one before, with an address of its own. */
export const savePhoto = async ({ user }: SignedIn, dataUrl: string | null) => {
  const bytes = dataUrl === null ? null : await redraw(dataUrl)

  await openDatabase().transaction(async (store) => {
    await store.delete(photo).where(eq(photo.userId, user.id))

    if (bytes === null) return

    await store.insert(photo).values({ id: crypto.randomUUID(), userId: user.id, bytes })
  })

  return done(null)
}

/** Only for who it belongs to. */
export const readPhoto = async ({ user }: SignedIn, id: string) => {
  const [row] = await openDatabase()
    .select({ bytes: photo.bytes })
    .from(photo)
    .where(and(eq(photo.id, id), eq(photo.userId, user.id)))

  return row?.bytes ?? null
}

export const saveSettings = async ({ user }: SignedIn, change: Partial<Settings>) => {
  await openDatabase()
    .update(customer)
    .set({ settings: sql`${customer.settings} || ${JSON.stringify(change)}::jsonb` })
    .where(eq(customer.userId, user.id))

  return done(null)
}

const isPaying = async (userId: string) => {
  const [row] = await openDatabase()
    .select({ status: subscription.status })
    .from(subscription)
    .where(eq(subscription.userId, userId))

  return row?.status === 'active' || row?.status === 'past-due'
}

/**
 * Erases the person. The receipts stay with the company, and point at nobody. Only who has no
 * password may leave it out.
 */
export const deleteAccount = async ({ user }: SignedIn, password: string | null) => {
  const { id, email } = user
  const hasPassword = (await findPassword(id)) !== null

  if (await isPaying(id)) return failed('active-subscription')

  if (hasPassword && !(await provePassword(id, password ?? ''))) return failed('wrong-password')

  await openDatabase().delete(authTables.user).where(eq(authTables.user.id, id))
  await sendMail({ kind: 'account-deleted', to: email, mail: writeDeletedMail() })

  return done(null)
}
