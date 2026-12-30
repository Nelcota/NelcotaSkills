import { MIN_PASSWORD_LENGTH } from '#shared/form'
import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

type PasswordRuleProps = {
  password: string
}

/** The one rule of a new password, with a check that lights up once it is met. */
export const PasswordRule = ({ password }: PasswordRuleProps) => {
  const isMet = password.length >= MIN_PASSWORD_LENGTH

  return (
    <span className="flex items-center gap-2">
      <Icon
        name="check"
        className={`size-4.5 ${isMet ? 'text-text' : 'text-edge-strong'}`}
      />

      {t('account.passwordRule')}
    </span>
  )
}
