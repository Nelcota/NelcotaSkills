import { and, desc, eq, gt, sql } from 'drizzle-orm'

import type { Access } from '#contract'
import { closeSessions, type SignedIn } from '#server/auth'
import { dayOf } from '#server/clock'
import { authTables, openDatabase } from '#server/database'
import { done } from '#server/http'
import { t } from '#shared/i18n'

const { session } = authTables

// Edge says it is Chrome too, and Chrome says it is Safari: the most particular comes first.
const BROWSERS = [
  { id: 'edge', name: 'Edge', mark: /\bEdg(?:e|A|iOS)?\// },
  { id: 'firefox', name: 'Firefox', mark: /\b(?:Firefox|FxiOS)\// },
  { id: 'chrome', name: 'Chrome', mark: /\b(?:Chrome|CriOS)\// },
  { id: 'safari', name: 'Safari', mark: /\bVersion\/.+Safari\// },
] as const

const SYSTEMS = [
  { id: 'apple', name: 'iPhone', isPhone: true, mark: /iPhone/ },
  { id: 'apple', name: 'iPad', isPhone: true, mark: /iPad/ },
  { id: 'android', name: 'Android', isPhone: true, mark: /Android/ },
  { id: 'windows', name: 'Windows', isPhone: false, mark: /Windows/ },
  { id: 'apple', name: 'Mac', isPhone: false, mark: /Macintosh/ },
] as const

/** The browser and the computer, from how the browser introduces itself. */
export const describePlace = (userAgent: string | null) => {
  const text = userAgent ?? ''
  const browser = BROWSERS.find(({ mark }) => mark.test(text)) ?? {
    id: null,
    name: t('mail.browserUnknown'),
  }
  const system = SYSTEMS.find(({ mark }) => mark.test(text)) ?? {
    id: null,
    name: t('mail.systemUnknown'),
    isPhone: false,
  }

  return {
    place: t('mail.place', { browser: browser.name, system: system.name }),
    browser: browser.id,
    system: system.id,
    isPhone: system.isPhone,
  }
}

/** Every browser where the account is open: this one first, then the ones used last. */
export const listAccesses = async (person: SignedIn): Promise<Access[]> => {
  const rows = await openDatabase()
    .select()
    .from(session)
    .where(and(eq(session.userId, person.user.id), gt(session.expiresAt, sql`now()`)))
    .orderBy(desc(session.updatedAt))

  const accesses = rows.map(({ id, token, userAgent, updatedAt }) => ({
    ...describePlace(userAgent),
    id,
    lastSeenOn: dayOf(updatedAt),
    isCurrent: token === person.session.token,
  }))

  return accesses.toSorted((a, b) => Number(b.isCurrent) - Number(a.isCurrent))
}

export const leaveAccess = async ({ user }: SignedIn, id: string) => {
  await openDatabase()
    .delete(session)
    .where(and(eq(session.id, id), eq(session.userId, user.id)))

  return done(null)
}

export const leaveOthers = async (person: SignedIn) => {
  await closeSessions(person.user.id, person.session.token)

  return done(null)
}
