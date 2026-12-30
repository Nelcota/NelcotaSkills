import { t } from '#shared/i18n'
import type { FieldProblem } from '#shared/ui'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Slips people make in the address of their provider, and what they meant. */
const DOMAIN_SLIPS = new Map([
  ['gamil.com', 'gmail.com'],
  ['gmai.com', 'gmail.com'],
  ['gmail.co', 'gmail.com'],
  ['gmail.con', 'gmail.com'],
  ['gmal.com', 'gmail.com'],
  ['gmial.com', 'gmail.com'],
  ['hotmail.con', 'hotmail.com'],
  ['hotmal.com', 'hotmail.com'],
  ['hotmial.com', 'hotmail.com'],
  ['outlok.com', 'outlook.com'],
  ['outloook.com', 'outlook.com'],
  ['yaho.com', 'yahoo.com'],
])

export const checkEmail = (text: string): FieldProblem | null => {
  const email = text.trim()

  if (email === '') return { problem: t('form.emailMissing'), fix: t('form.typeToContinue') }

  if (EMAIL.test(email)) return null

  return { problem: t('form.emailIncomplete'), fix: t('form.emailIncompleteFix') }
}

/** The address the person probably meant, or null when it looks right. */
export const suggestEmail = (text: string) => {
  const [user = '', domain = ''] = text.trim().split('@')
  const meant = DOMAIN_SLIPS.get(domain.toLowerCase())

  return meant === undefined || user === '' ? null : `${user}@${meant}`
}
