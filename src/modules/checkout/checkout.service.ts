import {
  addPeriod,
  type Coupon,
  discountOf,
  type Plan,
  PLAN_PRICES,
  type Session,
  YEARLY_SAVINGS,
} from '#shared/backend'
import { digitsOf, readDocument, readExpiry } from '#shared/form'
import { formatDay, formatMoney } from '#shared/format'
import { t } from '#shared/i18n'
import type { FieldProblem } from '#shared/ui'

import type {
  BuyerFields,
  BuyerProblems,
  CouponFailure,
  MethodKind,
  Quote,
} from './checkout.types'

const CARD_NUMBER_LENGTH = 16
const SECURITY_CODE_LENGTH = 3

type Purchase = {
  plan: Plan
  coupon: Coupon | null
  today: string
}

export const buildQuote = ({ plan, coupon, today }: Purchase): Quote => {
  const renewal = PLAN_PRICES[plan]
  const yearlyDiscount = plan === 'yearly' ? YEARLY_SAVINGS : 0
  const couponDiscount = coupon === null ? 0 : discountOf(plan, coupon.percent)

  return {
    plan,
    coupon,
    full: renewal + yearlyDiscount,
    yearlyDiscount,
    couponDiscount,
    total: renewal - couponDiscount,
    renewal,
    nextChargeOn: addPeriod(today, plan),
  }
}

/** How much less twelve months cost on the yearly plan. */
export const yearlySavingPercent = () => {
  return Math.round((YEARLY_SAVINGS / (PLAN_PRICES.monthly * 12)) * 100)
}

const checkDocument = (text: string): FieldProblem | null => {
  const state = readDocument(text)

  if (state === 'valid') return null

  if (state === 'empty') return { problem: t('checkout.documentMissing'), fix: '' }

  if (state === 'incomplete') {
    return {
      problem: t('checkout.documentIncomplete'),
      fix: t('checkout.documentIncompleteFix'),
    }
  }

  return { problem: t('checkout.documentInvalid'), fix: t('checkout.documentInvalidFix') }
}

const checkCardNumber = (text: string): FieldProblem | null => {
  const { length } = digitsOf(text)

  if (length === 0) return { problem: t('checkout.cardNumberMissing'), fix: '' }

  if (length >= CARD_NUMBER_LENGTH) return null

  return {
    problem: t('checkout.cardNumberIncomplete'),
    fix: t('checkout.cardNumberIncompleteFix'),
  }
}

const checkExpiry = (text: string, now: Date): FieldProblem | null => {
  if (text === '') return { problem: t('checkout.expiryMissing'), fix: '' }

  const state = readExpiry(text, now)

  if (state === 'valid') return null

  return {
    problem: t(state === 'past' ? 'checkout.expiryPast' : 'checkout.expiryIncomplete'),
    fix: '',
  }
}

const checkSecurityCode = (text: string): FieldProblem | null => {
  if (text === '') return { problem: t('checkout.securityCodeMissing'), fix: '' }

  if (text.length >= SECURITY_CODE_LENGTH) return null

  return { problem: t('checkout.securityCodeShort'), fix: '' }
}

const keepFound = (checks: Record<string, FieldProblem | null>): BuyerProblems => {
  return Object.fromEntries(Object.entries(checks).filter(([, problem]) => problem !== null))
}

/** What is missing or wrong in the form. The card only counts when it is the one paying. */
export const checkBuyer = (
  fields: BuyerFields,
  method: MethodKind,
  now: Date,
): BuyerProblems => {
  const name =
    fields.name.trim() === ''
      ? { problem: t('checkout.nameMissing'), fix: t('checkout.nameMissingFix') }
      : null
  const person = { name, document: checkDocument(fields.document) }

  if (method === 'pix') return keepFound(person)

  return keepFound({
    ...person,
    number: checkCardNumber(fields.number),
    expiry: checkExpiry(fields.expiry, now),
    securityCode: checkSecurityCode(fields.securityCode),
  })
}

const COUPON_PROBLEMS = {
  missing: { problem: 'checkout.couponMissing', fix: 'checkout.couponMissingFix' },
  'not-found': { problem: 'checkout.couponNotFound', fix: 'checkout.couponNotFoundFix' },
  expired: { problem: 'checkout.couponExpired', fix: 'checkout.couponExpiredFix' },
  'yearly-only': { problem: 'checkout.couponYearlyOnly', fix: 'checkout.couponYearlyOnlyFix' },
  'not-applied': { problem: 'checkout.couponNotApplied', fix: 'checkout.couponNotAppliedFix' },
} as const

/** A coupon the person can fix. With no answer from the server there is nothing of theirs to fix. */
export const describeCoupon = (failure: CouponFailure | null): FieldProblem | null => {
  if (failure === null || failure === 'offline' || failure === 'unavailable') return null

  const { problem, fix } = COUPON_PROBLEMS[failure]

  return { problem: t(problem), fix: t(fix) }
}

/** A subscription that still works is looked after in the customer's area, not bought again. */
export const isSubscribed = ({ subscription }: Session) => {
  return subscription !== null && subscription.status !== 'ended'
}

/** Milliseconds as 14:59. */
export const formatTimeLeft = (milliseconds: number) => {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000))

  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`
}

/** The middle of a CPF or CNPJ, enough for its owner to recognize it. */
export const hideDocument = (document: string) => {
  const digits = digitsOf(document)

  if (digits.length > 11) return `**.${digits.slice(2, 5)}.${digits.slice(5, 8)}/****-**`

  return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`
}

/** "R$ 99,90 em 28 de janeiro de 2027", with the day kept on one line. */
export const describeCharge = (cents: number, day: string) => {
  return t('checkout.charge', {
    amount: formatMoney(cents),
    day: formatDay(day).replaceAll(' ', '\u00A0'),
  })
}

export const periodOf = (plan: Plan) => {
  return t(plan === 'yearly' ? 'checkout.perYear' : 'checkout.perMonth')
}

export const everyOf = (plan: Plan) => {
  return t(plan === 'yearly' ? 'checkout.everyYear' : 'checkout.everyMonth')
}

/** What the button that pays promises: the exact amount, and how often. */
export const describePayment = (quote: Quote, method: MethodKind) => {
  const amount = formatMoney(quote.total)

  if (method === 'pix') return t('checkout.payPix', { amount })

  if (quote.coupon !== null) return t('checkout.payCardCoupon', { amount })

  return t(quote.plan === 'yearly' ? 'checkout.payCardYearly' : 'checkout.payCardMonthly', {
    amount,
  })
}
