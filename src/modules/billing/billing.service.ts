import type { PaymentMethod, Plan, Session, Subscription } from '#shared/backend'
import { PLAN_PRICES } from '#shared/backend'
import { formatDay, formatMoney } from '#shared/format'
import { t } from '#shared/i18n'

import type { PlanDone, PlanNews, PlanState } from './billing.types'

/** Null for who never subscribed. A canceled plan whose paid period is over counts as ended. */
export const readPlanState = (
  { subscription, receipts }: Session,
  today: string,
): PlanState | null => {
  if (subscription === null) return null

  const { status, usableUntil } = subscription
  const isRefunded = (receipts[0]?.refundedOn ?? null) !== null

  if (status === 'ended') return isRefunded ? 'refunded' : 'ended'

  if (status === 'canceled' && usableUntil < today) return 'ended'

  return status
}

/** Whether the ten paid skills work: a payment that failed still leaves some days. */
export const canUsePaidSkills = (session: Session, today: string) => {
  const state = readPlanState(session, today)

  if (state === 'past-due') {
    const graceUntil = session.subscription?.graceUntil ?? null

    return graceUntil === null || graceUntil >= today
  }

  return state === 'active' || state === 'canceled'
}

export const canAskRefund = ({ status, refundUntil }: Subscription, today: string) => {
  return status !== 'ended' && refundUntil !== null && refundUntil >= today
}

export const otherPlan = (plan: Plan): Plan => (plan === 'yearly' ? 'monthly' : 'yearly')

/** Such as "R$ 99,90 por mês". */
export const describePrice = (price: number, plan: Plan) => {
  const period = t(plan === 'yearly' ? 'billing.perYear' : 'billing.perMonth')

  return `${formatMoney(price)} ${period}`
}

export const describeMethod = (method: PaymentMethod) => {
  if (method.kind === 'pix') return t('billing.pix')

  return t('billing.card', { digits: method.lastDigits })
}

const DONE_NEWS = {
  plan: ['billing.planChangedTitle', 'billing.planChangedText'],
  method: ['billing.methodChangedTitle', 'billing.methodChangedText'],
  renewed: ['billing.renewedTitle', 'billing.renewedText'],
} as const satisfies Record<PlanDone, unknown>

const pastDueNews = (graceUntil: string | null, today: string): PlanNews => {
  const isOver = graceUntil !== null && graceUntil < today
  const day = formatDay(graceUntil ?? today, 'month')

  return {
    title: t('billing.pastDueTitle'),
    text: t(isOver ? 'billing.pastDueOver' : 'billing.pastDueText', { day }),
    isGood: false,
  }
}

const refundedNews = ({ account, receipts }: Session): PlanNews => ({
  title: t('billing.refundedTitle', { amount: formatMoney(receipts[0]?.total ?? 0) }),
  text: t('billing.refundedText', { email: account.email }),
  isGood: true,
})

/** What the top of the plan says when it is not simply paid and renewing. */
export const readPlanNews = (session: Session, today: string): PlanNews | null => {
  const { subscription, account } = session
  const state = readPlanState(session, today)

  if (subscription === null || state === null || state === 'active') return null

  if (state === 'past-due') return pastDueNews(subscription.graceUntil, today)

  if (state === 'refunded') return refundedNews(session)

  if (state === 'ended') {
    return { title: t('billing.endedTitle'), text: t('billing.endedText'), isGood: false }
  }

  const day = formatDay(subscription.usableUntil)

  return {
    title: t('billing.canceledTitle'),
    text: t('billing.canceledText', { day, email: account.email }),
    isGood: false,
  }
}

export const describeDone = (done: PlanDone): PlanNews => {
  const [title, text] = DONE_NEWS[done]

  return { title: t(title), text: t(text), isGood: true }
}

const list = new Intl.ListFormat('pt-BR')

type SkillNewsSource = {
  badge: 'new' | 'updated' | null
  news: { date: string } | null
}

const count = (total: number, one: 'billing.newOne' | 'billing.updatedOne') => {
  if (total === 0) return null

  if (total === 1) return t(one)

  return t(one === 'billing.newOne' ? 'billing.newMany' : 'billing.updatedMany', {
    count: total,
  })
}

/** Such as "3 atualizadas e 1 nova em dezembro", or null when nothing is new. */
export const describeSkillNews = (skills: readonly SkillNewsSource[]) => {
  const updated = skills.filter(({ badge }) => badge === 'updated').length
  const fresh = skills.filter(({ badge }) => badge === 'new').length
  const latest = skills
    .flatMap(({ news }) => news?.date ?? [])
    .toSorted((a, b) => a.localeCompare(b))
    .at(-1)
  const parts = [count(updated, 'billing.updatedOne'), count(fresh, 'billing.newOne')].filter(
    (part) => part !== null,
  )

  if (latest === undefined || parts.length === 0) return null

  // "28 de dezembro" without the day.
  const month = formatDay(latest, 'month').split(' ').at(-1) ?? ''

  return t('billing.skillNews', { news: list.format(parts), month })
}

const DAY_MS = 86_400_000

/** A month fits a blade for each day; a year gets one for each month. */
const MAX_BLADES = 31
const MONTHS = 12

/** The days from one date to another. */
export const countDays = (from: string, to: string) => {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS)
}

/** How far the next charge is, and how many blades say it. */
export const readCycle = (
  { plan, nextChargeOn }: Pick<Subscription, 'nextChargeOn' | 'plan'>,
  today: string,
) => {
  const start = new Date(nextChargeOn)

  start.setUTCMonth(start.getUTCMonth() - (plan === 'yearly' ? MONTHS : 1))

  const total = countDays(start.toISOString().slice(0, 10), nextChargeOn)
  const left = Math.min(Math.max(countDays(today, nextChargeOn), 0), total)
  const blades = total > MAX_BLADES ? MONTHS : total

  return { left, blades, lit: Math.ceil((left / total) * blades) }
}

/** When it is charged again, and how much when the plan changes that day. */
export const nextChargeOf = ({ nextPlan, nextChargeOn }: Subscription, state: PlanState) => {
  if (state === 'past-due') return t('billing.nextChargeWaiting')

  if (state !== 'active') return t('billing.nextChargeNone')

  const day = formatDay(nextChargeOn)

  if (nextPlan === null) return day

  return t('billing.nextChargeOther', { price: formatMoney(PLAN_PRICES[nextPlan]), day })
}
