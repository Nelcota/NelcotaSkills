import { t } from '#shared/i18n'
import { Icon, useCopy } from '#shared/ui'

const GROUP = /.{1,4}/g

type AppKeyProps = {
  value: string
}

/** The same key in letters: for who is on the phone itself, or cannot point a camera at a picture. */
export const AppKey = ({ value }: AppKeyProps) => {
  const { isCopied, copy } = useCopy()

  return (
    <div>
      <p className="text-note text-muted">{t('settings.appKey')}</p>

      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <code className="font-mono wrap-anywhere">{value.match(GROUP)?.join(' ')}</code>

        <button
          type="button"
          onClick={() => void copy(value)}
          className="button button-small button-outline"
        >
          <Icon
            name={isCopied ? 'check' : 'copy'}
            className="size-4.5"
          />

          <span aria-live="polite">{t(isCopied ? 'ui.copied' : 'settings.copyKey')}</span>
        </button>
      </div>
    </div>
  )
}
