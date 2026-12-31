import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { SettingSwitch } from './setting-switch'
import { SettingsSection } from './settings-section'

type MailSectionProps = {
  /** With no subscription there is no charge to be reminded of. */
  isSubscriber: boolean
  /** Where they go. */
  email: string
}

/** The e-mails the person chooses to get, and the ones that always arrive. */
export const MailSection = ({ isSubscriber, email }: MailSectionProps) => {
  return (
    <SettingsSection title={t('settings.mail')}>
      <div className="grid gap-5">
        {isSubscriber && (
          <SettingSwitch
            choice="hasChargeReminder"
            name={t('settings.reminder')}
            text={t('settings.reminderText', { email })}
          />
        )}

        <SettingSwitch
          choice="hasNewsByEmail"
          name={t('settings.news')}
          text={t('settings.newsText')}
        />

        <p className="flex gap-2.5 text-note text-muted">
          <span className="flex h-lh items-center">
            <Icon
              name="lock"
              className="size-4.5"
            />
          </span>

          {t('settings.mailAlways')}
        </p>
      </div>
    </SettingsSection>
  )
}
