import type { HelpTopic } from '#shared/backend'
import type { FieldProblem } from '#shared/ui'

export type HelpDraft = {
  topic: HelpTopic | null
  message: string
  /** Only asked of who is not signed in. */
  email: string
}

export type HelpProblems = Partial<Record<keyof HelpDraft, FieldProblem>>

/** The ways to solve it without waiting for an answer. */
export type ShortcutName =
  | 'changePayment'
  | 'connect'
  | 'forgot'
  | 'free'
  | 'password'
  | 'receipt'
  | 'refund'
  | 'signIn'
  | 'signUp'
