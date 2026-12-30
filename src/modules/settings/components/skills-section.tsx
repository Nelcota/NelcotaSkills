import { Link } from '@tanstack/react-router'

import { type Device, readSettings, useSession } from '#shared/backend'
import { t } from '#shared/i18n'

import { SettingRow } from './setting-row'
import { SettingSwitch } from './setting-switch'
import { SettingsSection } from './settings-section'
import { UpdateNow } from './update-now'

type SkillsSectionProps = {
  devices: readonly Device[]
}

/** How the skills keep up to date, and the way to the computers that have them. */
export const SkillsSection = ({ devices }: SkillsSectionProps) => {
  const session = useSession()

  const count = devices.filter(({ isConnected }) => isConnected).length

  return (
    <SettingsSection title={t('settings.skills')}>
      <div className="grid gap-5">
        <SettingSwitch
          choice="hasAutoUpdate"
          name={t('settings.autoUpdate')}
          text={t('settings.autoUpdateText')}
        />

        {!readSettings(session).hasAutoUpdate && <UpdateNow />}

        <SettingRow
          label={t('settings.computers')}
          value={
            count === 1
              ? t('settings.computerOne')
              : t('settings.computerMany', { count: String(count) })
          }
        >
          <Link
            to="/assinatura"
            className="button button-small button-outline"
          >
            {t('settings.see')}
          </Link>
        </SettingRow>
      </div>
    </SettingsSection>
  )
}
