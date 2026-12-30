import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

const NODE_SITE = 'https://nodejs.org'

/** What to do when the command did not work, folded until somebody needs it. */
export const Trouble = () => {
  return (
    <details className="group">
      <summary className="flex min-h-13 list-none items-center justify-between font-medium text-muted hover:text-text">
        {t('free.trouble')}

        <Icon
          name="down"
          className="size-4.5 transition-[rotate] duration-150 group-open:rotate-180"
        />
      </summary>

      <dl className="grid gap-x-9 gap-y-3.5 pt-0.5 pb-4 lg:grid-cols-2">
        <div>
          <dt className="font-medium">{t('free.npxProblem')}</dt>

          <dd className="text-note text-muted">
            {t('free.npxFixBefore')}{' '}
            <a
              href={NODE_SITE}
              target="_blank"
              rel="noopener"
              className="text-text text-link"
            >
              {t('free.nodeSite')}
            </a>
            {t('free.npxFixAfter')}
          </dd>
        </div>

        <div>
          <dt className="font-medium">{t('free.notSeenProblem')}</dt>

          <dd className="text-note text-muted">{t('free.notSeenFix')}</dd>
        </div>
      </dl>
    </details>
  )
}
