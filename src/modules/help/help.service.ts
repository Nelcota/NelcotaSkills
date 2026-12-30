import type { HelpTopic } from '#shared/backend'
import { checkEmail } from '#shared/form'
import { t } from '#shared/i18n'

import type { HelpDraft, HelpProblems, ShortcutName } from './help.types'

export const TOPICS = [
  { value: 'billing', icon: 'card', label: 'help.billing' },
  { value: 'access', icon: 'key', label: 'help.access' },
  { value: 'skill', icon: 'code', label: 'help.skill' },
  { value: 'refund', icon: 'refresh', label: 'help.refund' },
  { value: 'other', icon: 'chat', label: 'help.other' },
] as const satisfies readonly { value: HelpTopic; icon: string; label: string }[]

export const EMPTY_DRAFT: HelpDraft = { topic: null, message: '', email: '' }

/** Here the address is only where the answer goes, so its absence is said another way. */
const checkAnswerEmail = (email: string) => {
  if (email.trim() !== '') return checkEmail(email)

  return { problem: t('help.emailMissing'), fix: t('help.emailMissingFix') }
}

/** What still stops the message from being sent, field by field. */
export const findProblems = (draft: HelpDraft): HelpProblems => {
  const problems: HelpProblems = {}

  if (draft.topic === null) {
    problems.topic = { problem: t('help.topicMissing'), fix: t('help.topicMissingFix') }
  }

  const emailProblem = checkAnswerEmail(draft.email)

  if (emailProblem !== null) problems.email = emailProblem

  if (draft.message.trim() === '') {
    problems.message = { problem: t('help.messageMissing'), fix: t('help.messageMissingFix') }
  }

  return problems
}

export const labelOfTopic = (topic: HelpTopic) => {
  const { label } = TOPICS.find(({ value }) => value === topic) ?? TOPICS[4]

  return t(label)
}

/** What solves each subject without waiting for an answer. */
const FOR_CUSTOMER = {
  billing: ['changePayment', 'receipt'],
  access: ['password', 'connect'],
  skill: ['connect'],
  refund: ['refund', 'receipt'],
  other: [],
} as const satisfies Record<HelpTopic, readonly ShortcutName[]>

const FOR_VISITOR = {
  billing: ['signIn'],
  access: ['forgot', 'signUp'],
  skill: ['free', 'signIn'],
  refund: ['refund'],
  other: [],
} as const satisfies Record<HelpTopic, readonly ShortcutName[]>

export const listShortcuts = (
  topic: HelpTopic,
  isCustomer: boolean,
): readonly ShortcutName[] => {
  return (isCustomer ? FOR_CUSTOMER : FOR_VISITOR)[topic]
}
