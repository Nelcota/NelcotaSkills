import { backend, readSettings, useAction, useSession } from '#shared/backend'
import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { Avatar } from '#shared/ui'

const COLORS = [
  { color: 'graphite', name: 'settings.graphite' },
  { color: 'orange', name: 'settings.orange' },
  { color: 'sand', name: 'settings.sand' },
  { color: 'steel', name: 'settings.steel' },
  { color: 'green', name: 'settings.green' },
] as const

type AvatarColorsProps = {
  /** Whose letters they are. */
  name: string
}

/** The color of the letters, for who would rather not have a photo. It is saved when chosen. */
export const AvatarColors = ({ name }: AvatarColorsProps) => {
  const chosen = readSettings(useSession()).avatarColor

  const { error, run } = useAction()

  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 text-note text-muted">{t('settings.avatarColor')}</legend>

      <div className="flex flex-wrap gap-2 sm:gap-3">
        {COLORS.map(({ color, name: colorName }) => (
          <label
            key={color}
            htmlFor={`avatar-${color}`}
            title={t(colorName)}
            className="cursor-pointer rounded-pill p-0.5 outline-2 outline-transparent has-checked:outline-accent has-focus-visible:outline-info sm:p-1"
          >
            <input
              id={`avatar-${color}`}
              type="radio"
              name="avatar-color"
              value={color}
              checked={color === chosen}
              onChange={() =>
                void run(() => backend.account.saveSettings({ avatarColor: color }))
              }
              className="sr-only"
            />

            <Avatar
              name={name}
              photo={null}
              color={color}
              className="size-10 sm:size-11"
            />

            <span className="sr-only">{t(colorName)}</span>
          </label>
        ))}
      </div>

      <FailureNotice
        error={error}
        title={t('settings.failed')}
        reassurance={t('settings.mailSafe')}
      />
    </fieldset>
  )
}
