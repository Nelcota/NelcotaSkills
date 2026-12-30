export { backend, isDemo } from './backend'
export type {
  Access,
  Account,
  AssistantName,
  CardData,
  CommonFailure,
  Coupon,
  Device,
  DeviceRequest,
  HelpTicket,
  HelpTopic,
  LocalMail,
  Order,
  Outcome,
  PaymentMethod,
  PixCharge,
  PixStatus,
  Plan,
  Receipt,
  SecondStepProblem,
  Session,
  Settings,
  Subscription,
  Theme,
} from '#contract'
export { addDays, addPeriod, toDay } from '#contract'
export { demoInbox } from './demo-backend'
export type { DemoMail } from './demo-state'
export { discountOf, PLAN_PRICES, YEARLY_PRICE_PER_MONTH, YEARLY_SAVINGS } from '#contract'
export { readSettings } from '#contract'
export { localInbox } from './local-inbox'
export { useAction } from './use-action'
export { useIsHydrated, useIsReady, useSession, useSessionState } from './use-session'
