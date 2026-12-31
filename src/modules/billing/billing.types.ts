/** What the screens show about a subscription, by its status and by the day it is. */
export type PlanState =
  | 'active'
  | 'past-due'
  | 'canceled'
  /** Over because the money went back. */
  | 'refunded'
  | 'ended'

/** What the person just did, said at the top of the plan. */
export type PlanDone = 'plan' | 'method' | 'renewed'

export type PlanNews = {
  title: string
  text: string
  isGood: boolean
}

export type ReceiptFile = {
  name: string
  type: string
  text: string
}
