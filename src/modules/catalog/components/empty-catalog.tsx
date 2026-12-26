import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { sectionLink } from '#shared/router'
import { Icon } from '#shared/ui'

/** Shown when skills/ has nothing yet: it explains the one step that fills the catalog. */
export const EmptyCatalog = () => {
  return (
    <div className="stage grid items-center gap-8 p-6 md:grid-cols-2 lg:p-12">
      <div
        aria-hidden="true"
        className="overflow-hidden rounded-window border border-border-strong bg-bg p-6 font-mono text-label leading-7 text-text-muted"
      >
        <span className="block text-mint">{t('catalog.emptyPath')}</span>

        <span className="mt-3 block">{t('catalog.frontmatterFence')}</span>

        <span className="block whitespace-pre-wrap text-text">
          {t('catalog.emptyFrontmatter')}
        </span>

        <span className="block">{t('catalog.frontmatterFence')}</span>
      </div>

      <div>
        <h3 className="text-subtitle font-medium text-text">{t('catalog.emptyTitle')}</h3>

        <p className="mt-3 text-body text-text-muted">{t('catalog.emptyHint')}</p>

        <Link
          {...sectionLink('como-usar')}
          className="mt-8 button press button-quiet"
        >
          {t('catalog.emptyAction')}

          <Icon
            name="external"
            className="size-4"
          />
        </Link>
      </div>
    </div>
  )
}
