import { canUsePaidSkills, readPlanState } from '#modules/billing'
import type { Device, Session } from '#shared/backend'
import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'
import { connectedAssistants } from '#shared/ui'

import type { LibraryNews, LibrarySkill, LockReason } from './library.types'

const list = new Intl.ListFormat('pt-BR')

type Assistants = ReturnType<typeof connectedAssistants>

/** More names than this take three lines of a phone, and their logos are right beside. */
const MAX_NAMES = 2

/** Such as "Claude e Cursor conectados", or "5 assistentes conectados". */
export const describeConnected = (assistants: Assistants) => {
  if (assistants.length > MAX_NAMES) {
    return t('library.connectedCount', { count: assistants.length })
  }

  const names = list.format(assistants.map(({ name }) => name))

  return t(assistants.length === 1 ? 'library.connected' : 'library.connectedMany', { names })
}

/** Why the ten paid skills are closed, or null when they work. */
export const readLock = (session: Session, today: string): LockReason | null => {
  if (canUsePaidSkills(session, today)) return null

  const state = readPlanState(session, today)

  if (state === null) return 'never'

  return state === 'past-due' ? 'payment' : 'ended'
}

type FootInput = {
  isFree: boolean
  lock: LockReason | null
  assistants: Assistants
}

/** The last line of a skill: whether it is ready, and what is missing when it is not. */
export const describeFoot = ({ isFree, lock, assistants }: FootInput) => {
  if (lock !== null && !isFree) {
    const key = lock === 'payment' ? 'library.footLockedPayment' : 'library.footLocked'

    return { icon: 'lock', text: t(key) } as const
  }

  if (assistants.length === 0) {
    return { icon: 'power', text: t('library.footConnect') } as const
  }

  if (lock !== null) return { icon: 'check', text: t('library.footFree') } as const

  const where = list.format(assistants.map(({ name }) => t('library.inAssistant', { name })))

  return { icon: 'check', text: t('library.footReady', { where }) } as const
}

const pastDueNews = (graceUntil: string | null, today: string): LibraryNews => {
  const isOver = graceUntil !== null && graceUntil < today
  const day = formatDay(graceUntil ?? today, 'month')

  return {
    kind: 'past-due',
    title: t('library.pastDueTitle'),
    text: t(isOver ? 'library.pastDueOver' : 'library.pastDueText', { day }),
    action: t('library.changePayment'),
    to: '/assinatura',
  }
}

const connectNews = (devices: readonly Device[]): LibraryNews | null => {
  if (connectedAssistants(devices).length > 0) return null

  return {
    kind: 'connect',
    title: t('library.connectTitle'),
    text: t('library.connectText'),
    action: t('library.connect'),
    to: '/conectar',
  }
}

/** The one thing to solve first, or null. A payment comes before a computer. */
export const readLibraryNews = (session: Session, today: string): LibraryNews | null => {
  const { subscription, devices } = session
  const state = readPlanState(session, today)

  if (subscription === null || state === null || state === 'active') return connectNews(devices)

  if (state === 'past-due') return pastDueNews(subscription.graceUntil, today)

  if (state === 'canceled') {
    return {
      kind: 'canceled',
      title: t('library.canceledTitle'),
      text: t('library.canceledText', { day: formatDay(subscription.usableUntil) }),
      action: t('library.comeBack'),
      to: '/assinatura',
    }
  }

  return {
    kind: 'ended',
    title: t('library.endedTitle'),
    text: t('library.endedText'),
    action: t('library.subscribeAgain'),
    to: '/assinar',
  }
}

/** The skill the address names. An unknown name counts as none. */
export const findSkill = (skills: readonly LibrarySkill[], name: string | undefined) => {
  return skills.find((skill) => skill.name === name)
}

/** Without accents or capitals, since nobody searches with them. */
const simplify = (text: string) => {
  return text
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

/** The skills whose words have what was typed. */
export const searchSkills = (skills: readonly LibrarySkill[], query: string) => {
  const words = simplify(query).split(/\s+/).filter(Boolean)

  return skills.filter(({ name, title, use, category, asks }) => {
    const text = simplify([name, title, use, category, ...asks].join(' '))

    return words.every((word) => text.includes(word))
  })
}

/** The skills that changed, the latest first. */
export const listNews = (skills: readonly LibrarySkill[]) => {
  return skills
    .flatMap(({ name, title, icon, badge, news }) =>
      news === null ? [] : [{ name, title, icon, badge, news }],
    )
    .toSorted((one, other) => other.news.date.localeCompare(one.news.date))
}
