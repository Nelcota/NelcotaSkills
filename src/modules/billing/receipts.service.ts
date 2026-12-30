import type { Receipt, Session } from '#shared/backend'
import {
  isSamePeriod,
  type MarkedDays,
  monthOf,
  nameMonth,
  type Period,
  periodOfMonth,
  periodOfYear,
  shiftDay,
  yearOf,
} from '#shared/calendar'
import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'

import { readPlanState } from './billing.service'
import type { MethodFilter, PeriodShortcut, ReceiptSearch } from './receipts.types'

const RECENT_DAYS = 90

/** What is asked for, or the whole year of the latest receipt. */
export const readPeriod = (
  { de, ate }: ReceiptSearch,
  receipts: readonly Receipt[],
  today: string,
): Period => {
  const { from, to } = periodOfYear(yearOf(ate ?? de ?? receipts[0]?.paidOn ?? today))

  return { from: de ?? from, to: ate ?? to }
}

export const filterReceipts = (
  receipts: readonly Receipt[],
  { from, to }: Period,
  method: MethodFilter,
) => {
  return receipts.filter((receipt) => {
    if (receipt.paidOn < from || receipt.paidOn > to) return false

    return method === 'all' || receipt.method.kind === method
  })
}

/** What was paid and not given back. */
export const sumReceipts = (receipts: readonly Receipt[]) => {
  return receipts.reduce(
    (sum, { total, refundedOn }) => sum + (refundedOn === null ? total : 0),
    0,
  )
}

/** The next charge, or null when the subscription does not renew. */
export const readNextCharge = (session: Session, today: string) => {
  const { subscription } = session

  if (subscription === null || readPlanState(session, today) !== 'active') return null

  return { day: subscription.nextChargeOn, amount: subscription.price }
}

/** The days the calendar marks: each one paid, and the next charge. */
export const markCharges = (session: Session, today: string): MarkedDays => ({
  done: new Set(session.receipts.map(({ paidOn }) => paidOn)),
  next: readNextCharge(session, today)?.day ?? null,
})

const firstDayOf = (receipts: readonly Receipt[], today: string) => {
  return receipts.at(-1)?.paidOn ?? today
}

/** From the month of the first receipt to the month of the next charge. */
export const readLimits = (session: Session, today: string): Period => ({
  from: periodOfMonth(monthOf(firstDayOf(session.receipts, today))).from,
  to: periodOfMonth(monthOf(readNextCharge(session, today)?.day ?? today)).to,
})

/** The periods people ask for by name. */
export const listShortcuts = (
  receipts: readonly Receipt[],
  today: string,
): PeriodShortcut[] => [
  { name: t('billing.thisYear'), period: periodOfYear(yearOf(today)) },
  {
    name: t('billing.recentMonths'),
    period: { from: shiftDay(today, -RECENT_DAYS), to: today },
  },
  {
    name: t('billing.wholeTime'),
    period: { from: firstDayOf(receipts, today), to: today },
  },
]

/** The period in the fewest words: "em 2026", "em março de 2026", "de 1 de jan. a 5 de mar.". */
export const describePeriod = (period: Period) => {
  const { from, to } = period

  if (isSamePeriod(period, periodOfYear(yearOf(to)))) {
    return t('billing.inPeriod', { period: String(yearOf(to)) })
  }

  if (isSamePeriod(period, periodOfMonth(monthOf(to)))) {
    return t('billing.inPeriod', { period: nameMonth(monthOf(to)).toLowerCase() })
  }

  if (from === to) return t('billing.inPeriod', { period: formatDay(from) })

  if (monthOf(from) === monthOf(to)) {
    return t('billing.betweenDays', {
      from: String(Number(from.slice(-2))),
      to: formatDay(to, 'short'),
    })
  }

  return t('billing.betweenDays', {
    from: formatDay(from, yearOf(from) === yearOf(to) ? 'brief' : 'short'),
    to: formatDay(to, 'short'),
  })
}
