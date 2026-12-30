import { t } from '#shared/i18n'
import type { FieldProblem } from '#shared/ui'

/**
 * Where "Abrir o Gmail" and "Abrir o Outlook" lead. The demo sends no real mail, so both open its
 * own inbox. With the real back end, put https://mail.google.com and https://outlook.live.com here.
 */
export const MAILBOXES = [
  { label: 'account.openGmail', href: '/caixa-de-entrada' },
  { label: 'account.openOutlook', href: '/caixa-de-entrada' },
] as const

const CODE_LENGTH = 6

const HOME_OF_CUSTOMER = '/minhas-skills'

/** Only the digits of what was typed or pasted, so "482 913" works. */
export const cleanCode = (text: string) => text.replaceAll(/\D/g, '').slice(0, CODE_LENGTH)

export const checkCode = (code: string): FieldProblem | null => {
  if (code === '') {
    return { problem: t('account.codeMissing'), fix: t('account.codeMissingFix') }
  }

  const missing = CODE_LENGTH - code.length

  if (missing <= 0) return null

  const fix =
    missing === 1 ? t('account.codeOneNumber') : t('account.codeNumbers', { count: missing })

  return { problem: t('account.codeIncomplete'), fix }
}

/** Where to go after signing in: the page that asked for it, as long as it is one of this site. */
export const readReturnPath = (path: string | undefined) => {
  if (path === undefined || !/^\/(?![/\\])/.test(path)) return HOME_OF_CUSTOMER

  return path === '/entrar' ? HOME_OF_CUSTOMER : path
}
