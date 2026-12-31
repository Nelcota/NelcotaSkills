import type { CommonFailure, Coupon, PaymentMethod, Plan } from '#shared/backend'
import type { FieldProblem } from '#shared/ui'

export type MethodKind = PaymentMethod['kind']

/** What the person types, masked. */
export type BuyerFields = {
  name: string
  document: string
  number: string
  expiry: string
  securityCode: string
}

export type BuyerField = keyof BuyerFields

export type BuyerProblems = Partial<Record<BuyerField, FieldProblem>>

export type CouponFailure =
  | CommonFailure
  | 'expired'
  | 'missing'
  | 'not-applied'
  | 'not-found'
  | 'yearly-only'

/** Every amount and date of the purchase, in cents and days. */
export type Quote = {
  plan: Plan
  coupon: Coupon | null
  /** Before any discount: the yearly plan at the monthly price. */
  full: number
  yearlyDiscount: number
  couponDiscount: number
  /** What is paid now. */
  total: number
  /** What each renewal costs. */
  renewal: number
  nextChargeOn: string
}
