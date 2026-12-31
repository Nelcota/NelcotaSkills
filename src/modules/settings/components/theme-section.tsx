import type { Theme } from '#shared/backend'
import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { useTheme } from '#shared/theme'
import { CheckMark } from '#shared/ui'

import { useChooseTheme } from '../hooks/use-choose-theme'
import { SettingSwitch } from './setting-switch'
import { SettingsSection } from './settings-section'
import { ThemeSample } from './theme-sample'

const THEMES = [
  { theme: 'light', name: 'settings.light' },
  { theme: 'dark', name: 'settings.dark' },
  { theme: 'system', name: 'settings.system' },
] as const

type ThemeOptionProps = (typeof THEMES)[number] & {
  isChosen: boolean
  onChoose: (theme: Theme) => void
}

const ThemeOption = ({ theme, name, isChosen, onChoose }: ThemeOptionProps) => {
  return (
    <label
      htmlFor={`theme-${theme}`}
      className="grid cursor-pointer items-center gap-3 rounded-box well p-3 outline-info has-focus-visible:outline-3 max-sm:grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)]"
    >
      <input
        id={`theme-${theme}`}
        type="radio"
        name="theme"
        value={theme}
        checked={isChosen}
        onChange={() => onChoose(theme)}
        className="sr-only"
      />

      <ThemeSample theme={theme} />

      <span className="flex flex-wrap items-center justify-between gap-2 px-1">
        {t(name)}
        <CheckMark isChecked={isChosen} />
      </span>
    </label>
  )
}

type ThemeSectionProps = {
  /** Alone in its row. */
  isWide: boolean
}

/** Light, dark or as the computer is. The page itself changes as soon as one is chosen. */
export const ThemeSection = ({ isWide }: ThemeSectionProps) => {
  const chosen = useTheme()
  const { error, choose } = useChooseTheme()

  return (
    <SettingsSection
      title={t('settings.look')}
      className={isWide ? 'xl:col-span-3' : 'xl:col-span-2'}
    >
      <fieldset className="grid min-w-0 gap-3 sm:grid-cols-3">
        <legend className="sr-only">{t('settings.look')}</legend>

        {THEMES.map((option) => (
          <ThemeOption
            key={option.theme}
            {...option}
            isChosen={option.theme === chosen}
            onChoose={(theme) => void choose(theme)}
          />
        ))}
      </fieldset>

      <p className="pt-4 pb-5 text-note text-muted">{t('settings.systemText')}</p>

      <SettingSwitch
        choice="isCalm"
        name={t('settings.calm')}
        text={t('settings.calmText')}
      />

      <FailureNotice
        error={error}
        title={t('settings.failed')}
        reassurance={t('settings.themeSafe')}
      />
    </SettingsSection>
  )
}
