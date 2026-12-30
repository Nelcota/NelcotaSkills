import type { DemoMail, HelpTopic, PaymentMethod, Plan, Session } from '#shared/backend'
import { formatDay, formatMoney } from '#shared/format'
import { t, type TranslationKey } from '#shared/i18n'

/** A code in two halves, easier to read and to type: 482 913. */
export const formatCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`

export const describePlan = (plan: Plan) => {
  return t(plan === 'yearly' ? 'inbox.yearly' : 'inbox.monthly')
}

export const describeMethod = (method: PaymentMethod) => {
  if (method.kind === 'pix') return t('inbox.pix')

  return t('inbox.card', { digits: method.lastDigits })
}

const TOPICS = {
  billing: 'inbox.topicBilling',
  access: 'inbox.topicAccess',
  skill: 'inbox.topicSkill',
  refund: 'inbox.topicRefund',
  other: 'inbox.topicOther',
} as const satisfies Record<HelpTopic, TranslationKey>

export const describeTopic = (topic: HelpTopic) => t(TOPICS[topic])

/** The receipt a message talks about, while its account is open. */
export const findReceipt = (mail: DemoMail, session: Session | null) => {
  return session?.receipts.find(({ id }) => id === mail.reference) ?? null
}

export const renewalTitle = (session: Session | null) => {
  const day = session?.subscription?.nextChargeOn

  if (day === undefined) return t('inbox.renewalTitlePlain')

  return t('inbox.renewalTitle', { day: formatDay(day, 'month') })
}

const PLAIN_SUBJECTS = {
  'confirm-account': 'inbox.confirmTitle',
  'sign-in-link': 'inbox.signInSubject',
  'new-password-link': 'inbox.passwordTitle',
  'new-email-link': 'inbox.newEmailTitle',
  'email-changed': 'inbox.changedTitle',
  receipt: 'inbox.paidTitle',
  'renewal-notice': 'inbox.renewalTitlePlain',
  'payment-failed': 'inbox.failedTitle',
  'subscription-ended': 'inbox.endedTitle',
  'subscription-canceled': 'inbox.canceledSubject',
  refund: 'inbox.refundTitle',
  'help-received': 'inbox.helpTitle',
  'connect-command': 'inbox.connectSubject',
  'account-deleted': 'inbox.deletedSubject',
  'security-change': 'inbox.securitySubject',
  'skill-news': 'inbox.newsTitle',
} as const satisfies Record<DemoMail['kind'], TranslationKey>

const amountSubject = (mail: DemoMail, session: Session | null) => {
  const receipt = findReceipt(mail, session)

  if (receipt === null) return null

  const amount = formatMoney(receipt.total)

  if (mail.kind === 'receipt') return t('inbox.paidSubject', { amount })

  return mail.kind === 'refund' ? t('inbox.refundSubject', { amount }) : null
}

/** The subject of a message, with its code, day or amount when there is one. */
export const subjectOf = (mail: DemoMail, session: Session | null) => {
  if (mail.kind === 'renewal-notice') return renewalTitle(session)

  if (mail.kind === 'confirm-account' && mail.secret !== null) {
    return t('inbox.confirmSubject', { code: formatCode(mail.secret) })
  }

  if (mail.news !== null) return t('inbox.newsSubject', { skill: mail.news.skill })

  return amountSubject(mail, session) ?? t(PLAIN_SUBJECTS[mail.kind])
}
