import { useRef, useState } from 'react'

import { useToday } from '#modules/billing'
import type { Coupon, Order, Plan } from '#shared/backend'
import { focusFirstError } from '#shared/form'

import { buildQuote } from '../checkout.service'
import type { BuyerFields, MethodKind } from '../checkout.types'
import { useAuthorization } from './use-authorization'
import { useBuyer } from './use-buyer'
import { useCoupon } from './use-coupon'
import { usePayment } from './use-payment'

const buildOrder = (plan: Plan, fields: BuyerFields, coupon: Coupon | null): Order => ({
  plan,
  name: fields.name.trim(),
  document: fields.document,
  couponCode: coupon?.code ?? null,
})

/** The whole purchase: the plan, who pays, how, the coupon and the try. */
export const useCheckout = (initialName: string, initialPlan: Plan) => {
  const area = useRef<HTMLDivElement>(null)
  const today = useToday()
  const [plan, setPlan] = useState(initialPlan)
  const [method, setMethod] = useState<MethodKind>('pix')
  const authorization = useAuthorization()
  const buyer = useBuyer(initialName)
  const coupon = useCoupon(plan, () => authorization.change(false))
  const payment = usePayment()

  const choosePlan = async (next: Plan) => {
    setPlan(next)
    authorization.change(false)
    await coupon.followPlan(next)
  }

  const chooseMethod = (next: MethodKind) => {
    setMethod(next)
    payment.clearError()
    buyer.clearProblems()
  }

  const pay = async () => {
    if (coupon.isBusy) return

    // Every check runs, so everything to fix shows at once.
    const checks = [buyer.check(method), coupon.isSettled(), authorization.check()]

    if (checks.includes(false)) {
      focusFirstError(area.current)

      return
    }

    const order = buildOrder(plan, buyer.fields, coupon.applied)
    const isAccepted = await payment.pay(order, method === 'pix' ? null : buyer.fields)

    if (isAccepted) return

    buyer.refuseCard()
    focusFirstError(area.current)
  }

  return {
    area,
    quote: buildQuote({ plan, coupon: coupon.applied, today }),
    method,
    buyer,
    coupon,
    authorization,
    payment,
    choosePlan,
    chooseMethod,
    pay,
  }
}

export type Checkout = ReturnType<typeof useCheckout>
