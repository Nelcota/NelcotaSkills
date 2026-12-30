import { eq } from 'drizzle-orm'

import { discountOf, type Plan, PLAN_PRICES } from '#contract'
import { TRIES } from '#server/auth'
import { readToday } from '#server/clock'
import { readConfig } from '#server/config'
import { openDatabase, tables } from '#server/database'
import { done, failed } from '#server/http'
import { takeTurn } from '#server/limits'

/** Shows, on a developer's computer, what happens when the coupon cannot be checked. */
const DOWN_CODE = 'SEMREDE'

/** Codes are short words: nobody gets to try them all. */
const GUESSES = { max: 20, minutes: TRIES.minutes } as const

type CouponRequest = { code: string; plan: Plan }

const findCoupon = async ({ code: typed, plan }: CouponRequest) => {
  const code = typed.trim().toUpperCase()

  if (readConfig().IS_LOCAL && code === DOWN_CODE) return failed('unavailable')

  const [coupon] = await openDatabase()
    .select()
    .from(tables.coupon)
    .where(eq(tables.coupon.code, code))

  if (coupon === undefined) return failed('not-found')

  if (coupon.expiresOn !== null && coupon.expiresOn < (await readToday())) {
    return failed('expired')
  }

  if (coupon.isYearlyOnly && plan === 'monthly') return failed('yearly-only')

  return done({ code: coupon.code, percent: coupon.percent })
}

export const checkCoupon = async (userId: string, request: CouponRequest) => {
  if (!(await takeTurn(`coupon:${userId}`, GUESSES))) return failed('not-found')

  return findCoupon(request)
}

/** What the first charge costs. The browser never says the price: the server works it out. */
export const quote = async (plan: Plan, couponCode: string | null) => {
  if (couponCode === null) return { couponCode, discount: 0, total: PLAN_PRICES[plan] }

  const coupon = await findCoupon({ code: couponCode, plan })

  if (!coupon.ok) return null

  const discount = discountOf(plan, coupon.value.percent)

  return { couponCode: coupon.value.code, discount, total: PLAN_PRICES[plan] - discount }
}
