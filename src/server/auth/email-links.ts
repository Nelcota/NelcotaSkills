import { createHash, randomBytes } from 'node:crypto'

import { and, eq, gt, isNull, sql } from 'drizzle-orm'

import type { EmailLinkPurpose } from '#contract'
import { openDatabase, tables } from '#server/database'
import { LINK_MINUTES } from '#server/mail'

const { emailLink } = tables

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

export const newToken = () => randomBytes(32).toString('base64url')

type NewLink = {
  purpose: EmailLinkPurpose
  email: string
  userId: string | null
}

/** Gives the token of a new link. It is not kept anywhere: only its hash is. */
export const createLink = async (link: NewLink) => {
  const token = newToken()

  await openDatabase()
    .insert(emailLink)
    .values({
      ...link,
      tokenHash: hashToken(token),
      expiresAt: sql`now() + make_interval(mins => ${LINK_MINUTES})`,
    })

  return token
}

const isOpen = (token: string) => {
  return and(
    eq(emailLink.tokenHash, hashToken(token)),
    isNull(emailLink.usedAt),
    gt(emailLink.expiresAt, sql`now()`),
  )
}

export const findLink = async (token: string) => {
  const [link] = await openDatabase().select().from(emailLink).where(isOpen(token))

  return link ?? null
}

/** Uses the link up. Of two clicks at the same moment, only one gets it. */
export const spendLink = async (token: string) => {
  const [link] = await openDatabase()
    .update(emailLink)
    .set({ usedAt: sql`now()` })
    .where(isOpen(token))
    .returning()

  return link ?? null
}
