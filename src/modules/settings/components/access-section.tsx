import { Link } from '@tanstack/react-router'

import { LinkAnswer, usePasswordLink } from '#modules/billing'
import type { Account, Session } from '#shared/backend'
import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { BusyButton, Icon } from '#shared/ui'

import { GoogleRow } from './google-row'
import { SettingRow } from './setting-row'
import { SettingsSection } from './settings-section'
import { TwoStepsRow } from './two-steps-row'

const BUTTON = 'button button-small button-outline'

const EmailRow = ({ email }: Pick<Account, 'email'>) => {
  return (
    <SettingRow
      label={t('settings.email')}
      value={email}
    >
      <Link
        to="/assinatura/email"
        className={BUTTON}
      >
        <Icon
          name="mail"
          className="size-5 max-sm:hidden"
        />

        {t('billing.changeEmail')}
      </Link>
    </SettingRow>
  )
}

/** Who came through Google has no password, and may create one. */
const PasswordRow = ({ email, hasPassword }: Account) => {
  const link = usePasswordLink(email)

  return (
    <div>
      <SettingRow
        label={t('settings.password')}
        value={t(hasPassword ? 'settings.passwordSet' : 'settings.passwordNone')}
      >
        {!link.isSent && (
          <BusyButton
            type="button"
            isBusy={link.isBusy}
            busyLabel={t('ui.sending')}
            onClick={link.send}
            className={BUTTON}
          >
            <Icon
              name="key"
              className="size-5 max-sm:hidden"
            />

            {t(hasPassword ? 'billing.changePassword' : 'billing.createPassword')}
          </BusyButton>
        )}
      </SettingRow>

      <LinkAnswer
        link={link}
        text={t('billing.linkSent')}
      />

      <FailureNotice
        error={link.error}
        title={t('billing.linkFailed')}
      />
    </div>
  )
}

type AccessSectionProps = {
  session: Session
}

/** Every way the person gets in, and what protects it. */
export const AccessSection = ({ session }: AccessSectionProps) => {
  const { account } = session

  return (
    <SettingsSection title={t('settings.access')}>
      <div className="grid gap-5">
        <EmailRow email={account.email} />

        <PasswordRow {...account} />

        <GoogleRow account={account} />

        {account.hasPassword && <TwoStepsRow account={account} />}
      </div>
    </SettingsSection>
  )
}
