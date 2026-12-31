import type { Plan } from './backend-types.ts'

/** In cents. */
export const PLAN_PRICES = { monthly: 9990, yearly: 89_900 } as const satisfies Record<
  Plan,
  number
>

/** Twelve months on the monthly plan cost this much more than the yearly plan. */
export const YEARLY_SAVINGS = PLAN_PRICES.monthly * 12 - PLAN_PRICES.yearly

export const YEARLY_PRICE_PER_MONTH = Math.round(PLAN_PRICES.yearly / 12)

/** What a coupon takes off the first charge, in cents. */
export const discountOf = (plan: Plan, percent: number) => {
  return Math.round((PLAN_PRICES[plan] * percent) / 100)
}
