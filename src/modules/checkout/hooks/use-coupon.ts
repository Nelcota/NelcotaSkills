import { useState } from 'react'

import { backend, type Coupon, type Plan } from '#shared/backend'

import type { CouponFailure } from '../checkout.types'

const YEARLY_COUPON_FAILURE = 'yearly-only'

/** The coupon being typed, or the one applied. One that was typed and not applied blocks paying. */
export const useCoupon = (plan: Plan, onPriceChange: () => void) => {
  const [code, setCode] = useState('')
  const [applied, setApplied] = useState<Coupon | null>(null)
  const [failure, setFailure] = useState<CouponFailure | null>(null)
  const [isBusy, setIsBusy] = useState(false)

  const check = async (nextPlan: Plan) => {
    setIsBusy(true)

    try {
      const outcome = await backend.billing.checkCoupon({ code: code.trim(), plan: nextPlan })

      setFailure(outcome.ok ? null : outcome.error)
      setApplied(outcome.ok ? outcome.value : null)
      onPriceChange()

      return outcome.ok
    } finally {
      setIsBusy(false)
    }
  }

  const apply = async () => {
    if (isBusy) return false

    if (code.trim() !== '') return check(plan)

    setFailure('missing')

    return false
  }

  /** The other plan may not take the same coupon, so the server is asked again. */
  const followPlan = async (nextPlan: Plan) => {
    if (applied !== null) await check(nextPlan)

    if (failure === YEARLY_COUPON_FAILURE) setFailure(null)
  }

  const change = (text: string) => {
    setFailure(null)
    setCode(text.toUpperCase())
  }

  const remove = () => {
    setApplied(null)
    change('')
    onPriceChange()
  }

  const isSettled = () => {
    if (applied !== null || code.trim() === '') return true

    if (failure === null || failure === 'offline' || failure === 'unavailable') {
      setFailure('not-applied')
    }

    return false
  }

  return { code, applied, failure, isBusy, apply, followPlan, change, remove, isSettled }
}

export type CouponState = ReturnType<typeof useCoupon>
