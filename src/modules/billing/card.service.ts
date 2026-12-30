import type { CardData } from '#shared/backend'
import { digitsOf, readExpiry } from '#shared/form'
import { t } from '#shared/i18n'
import type { FieldProblem } from '#shared/ui'

const CARD_DIGITS = 16
const CODE_DIGITS = 3

export type CardProblems = Record<keyof CardData, FieldProblem | null>

export const EMPTY_CARD: CardData = { number: '', expiry: '', securityCode: '' }

const checkNumber = (number: string): FieldProblem | null => {
  const digits = digitsOf(number)

  if (digits === '') return { problem: t('billing.numberMissing'), fix: '' }

  if (digits.length < CARD_DIGITS) {
    return { problem: t('billing.numberShort'), fix: t('billing.numberShortFix') }
  }

  return null
}

const checkExpiry = (expiry: string, now: Date): FieldProblem | null => {
  if (expiry === '') return { problem: t('billing.expiryMissing'), fix: '' }

  const state = readExpiry(expiry, now)

  if (state === 'valid') return null

  return {
    problem: t(state === 'past' ? 'billing.expiryPast' : 'billing.expiryShort'),
    fix: '',
  }
}

const checkCode = (code: string): FieldProblem | null => {
  if (code === '') return { problem: t('billing.codeMissing'), fix: '' }

  if (code.length < CODE_DIGITS) return { problem: t('billing.codeShort'), fix: '' }

  return null
}

export const checkCard = (card: CardData, now: Date): CardProblems => ({
  number: checkNumber(card.number),
  expiry: checkExpiry(card.expiry, now),
  securityCode: checkCode(card.securityCode),
})

export const isGoodCard = (problems: CardProblems) => {
  return Object.values(problems).every((problem) => problem === null)
}
