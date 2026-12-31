import { t } from '#shared/i18n'
import type { FieldProblem } from '#shared/ui'

export const MIN_PASSWORD_LENGTH = 8

/** A password being created: only its length is asked for. */
export const checkNewPassword = (password: string): FieldProblem | null => {
  if (password === '') {
    return { problem: t('form.newPasswordMissing'), fix: t('form.newPasswordMissingFix') }
  }

  const missing = MIN_PASSWORD_LENGTH - password.length

  if (missing <= 0) return null

  const fix = missing === 1 ? t('form.oneCharacter') : t('form.characters', { count: missing })

  return { problem: t('form.passwordShort'), fix }
}

export const checkPassword = (password: string): FieldProblem | null => {
  if (password !== '') return null

  return { problem: t('form.passwordMissing'), fix: t('form.typeToContinue') }
}
